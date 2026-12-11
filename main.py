from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import numpy as np
from collections import defaultdict

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

class CircuitData(BaseModel):
    components: list
    wires: list

@app.post("/simulate")
def simulate_circuit(data: CircuitData):
    components = data.components
    wires = data.wires
    if len(wires) < 1:
        return {"status": "error", "message": "Circuit incomplete."}

    def get_comp_index(comp_dict):
        for i, c in enumerate(components):
            if c['x'] == comp_dict['x'] and c['y'] == comp_dict['y']:
                return i
        return -1

    adj_list = defaultdict(list)
    for w in wires:
        c1, c2 = get_comp_index(w['startComp']), get_comp_index(w['endComp'])
        if c1 == -1 or c2 == -1:
            continue
        t1, t2 = f"{c1}_{w['startNode']}", f"{c2}_{w['endNode']}"
        adj_list[t1].append(t2)
        adj_list[t2].append(t1)

    def get_pin_count(comp_type):
        if comp_type == 'OpAmp': return 5
        if comp_type == 'NPN': return 3
        if comp_type in ('VCC', 'VEE', 'GND'): return 1
        return 2

    visited = set()
    node_map = {}

    # 1. Assign all GND-connected terminals to Node 0 first
    gnd_terms = [f"{i}_0" for i, c in enumerate(components) if c['type'] == 'GND']
    if gnd_terms:
        stack = list(gnd_terms)
        while stack:
            curr = stack.pop()
            if curr not in visited:
                visited.add(curr)
                node_map[curr] = 0
                stack.extend(adj_list[curr])
        current_node_id = 1
    else:
        current_node_id = 0  # Fallback: first discovered net becomes Node 0

    # 2. Extract remaining nodes
    for i, comp in enumerate(components):
        for t in range(get_pin_count(comp['type'])):
            term = f"{i}_{t}"
            if term not in visited:
                stack = [term]
                while stack:
                    curr = stack.pop()
                    if curr not in visited:
                        visited.add(curr)
                        node_map[curr] = current_node_id
                        stack.extend(adj_list[curr])
                current_node_id += 1

    num_nodes = max(0, current_node_id - 1)
    v_sources = [c for c in components if c['type'] in ('Battery', 'Ammeter', 'OpAmp', 'VCC', 'VEE')]
    matrix_size = num_nodes + len(v_sources)

    if matrix_size == 0:
        return {"status": "error", "message": "No solvable nodes."}

    # Track non-linear operating points
    prev_V = np.zeros(num_nodes + 1)  # Node voltages (index 0 is always 0.0V)
    diodes = [(i, c) for i, c in enumerate(components) if c['type'] in ('Diode', 'LED')]
    npns = [(i, c) for i, c in enumerate(components) if c['type'] == 'NPN']
    ideal_diodes = [(i, c) for i, c in enumerate(components) if c['type'] == 'IdealDiode']
    ideal_state = {i: False for i, _ in ideal_diodes}  # False = OFF, True = ON

    Vd_guess = {i: 0.1 for i, _ in diodes}
    Vbe_guess = {i: 0.1 for i, _ in npns}
    Vbc_guess = {i: 0.0 for i, _ in npns}

    # --- NEWTON-RAPHSON LOOP ---
    for iteration in range(150):
        A = np.zeros((matrix_size, matrix_size))
        z = np.zeros(matrix_size)

        # Tiny Gmin to ground prevents singular matrices on floating pins
        for n in range(num_nodes):
            A[n, n] += 1e-12

        def add_A(r, c, val):
            if r != 0 and c != 0:
                A[r - 1, c - 1] += val

        def add_z(r, val):
            if r != 0:
                z[r - 1] += val

        v_source_idx = num_nodes
        ammeter_indices = {}

        for i, comp in enumerate(components):
            ctype = comp['type']
            n0 = node_map.get(f"{i}_0", 0)
            n1 = node_map.get(f"{i}_1", 0)
            n2 = node_map.get(f"{i}_2", 0)
            n3 = node_map.get(f"{i}_3", 0)
            n4 = node_map.get(f"{i}_4", 0)

            if ctype == 'Resistor':
                G = 1.0 / float(comp['value'])
                add_A(n0, n0, G); add_A(n1, n1, G)
                add_A(n0, n1, -G); add_A(n1, n0, -G)

            elif ctype == 'Switch':
                R = 1e-6 if comp.get('isClosed', False) else 1e12
                G = 1.0 / R
                add_A(n0, n0, G); add_A(n1, n1, G)
                add_A(n0, n1, -G); add_A(n1, n0, -G)
                
            elif ctype == 'IdealDiode':
                G = 1e6 if ideal_state[i] else 1e-12
                add_A(n0, n0, G); add_A(n1, n1, G)
                add_A(n0, n1, -G); add_A(n1, n0, -G)

            elif ctype in ('VCC', 'VEE'):
                V = float(comp['value'])
                if n0 != 0:
                    A[n0 - 1, v_source_idx] += 1
                    A[v_source_idx, n0 - 1] += 1
                z[v_source_idx] = V
                v_source_idx += 1

            elif ctype in ('Battery', 'Ammeter'):
                V = float(comp['value']) if ctype == 'Battery' else 0.0
                if n1 != 0:
                    A[n1 - 1, v_source_idx] += 1
                    A[v_source_idx, n1 - 1] += 1
                if n0 != 0:
                    A[n0 - 1, v_source_idx] -= 1
                    A[v_source_idx, n0 - 1] -= 1
                z[v_source_idx] = V
                if ctype == 'Ammeter':
                    ammeter_indices[i] = v_source_idx
                v_source_idx += 1

            elif ctype == 'OpAmp':
                # n0: Inv (-), n1: Non-Inv (+), n2: Out, n3: V+, n4: V-
                vp = prev_V[n3]
                vm = prev_V[n4]
                v_diff = prev_V[n1] - prev_V[n0]
                v_mid = 0.5 * (vp + vm)
                v_amp = max(0.0, 0.5 * (vp - vm))

                if v_amp < 1e-4:
                    # Unpowered Op-Amp
                    v_target = v_mid
                    gain = 0.0
                else:
                    A_ol = 1000.0
                    arg = np.clip(A_ol * v_diff / v_amp, -20.0, 20.0)
                    th = np.tanh(arg)
                    v_target = v_mid + v_amp * th
                    gain = A_ol * (1.0 - th * th)
                if n2 != 0:
                    A[n2 - 1, v_source_idx] += 1
                    A[v_source_idx, n2 - 1] += 1
                if n1 != 0:
                    A[v_source_idx, n1 - 1] -= gain
                if n0 != 0:
                    A[v_source_idx, n0 - 1] += gain
                
                # NEW: Add 75 Ohm internal output resistance
                A[v_source_idx, v_source_idx] -= 10.0
                
                z[v_source_idx] = v_target - gain * v_diff
                v_source_idx += 1

            elif ctype in ('Diode', 'LED'):
                target_Vf = float(comp['value'])
                Vt = target_Vf / 26.9
                Is = 1e-12
                V_d = max(-target_Vf, min(Vd_guess[i], target_Vf * 1.5))

                Geq = (Is / Vt) * np.exp(V_d / Vt)
                Ieq = Is * (np.exp(V_d / Vt) - 1) - Geq * V_d

                add_A(n0, n0, Geq); add_A(n1, n1, Geq)
                add_A(n0, n1, -Geq); add_A(n1, n0, -Geq)
                add_z(n0, -Ieq); add_z(n1, Ieq)

            elif ctype == 'NPN':
                # Full Ebers-Moll Model: n0=Base, n1=Collector, n2=Emitter
                beta_f = max(1.0, float(comp['value']))
                beta_r = 1.0
                af = beta_f / (beta_f + 1.0)
                ar = beta_r / (beta_r + 1.0)
                Is = 1e-12
                Vt = 0.026

                vbe = max(-1.0, min(Vbe_guess[i], 0.9))
                vbc = max(-1.0, min(Vbc_guess[i], 0.9))

                Gf = (Is / Vt) * np.exp(vbe / Vt)
                IeqF = Is * (np.exp(vbe / Vt) - 1) - Gf * vbe

                Gr = (Is / Vt) * np.exp(vbc / Vt)
                IeqR = Is * (np.exp(vbc / Vt) - 1) - Gr * vbc

                # Base (n0)
                add_A(n0, n0, (1 - af) * Gf + (1 - ar) * Gr)
                add_A(n0, n2, -(1 - af) * Gf)
                add_A(n0, n1, -(1 - ar) * Gr)
                add_z(n0, -((1 - af) * IeqF + (1 - ar) * IeqR))

                # Collector (n1)
                add_A(n1, n0, af * Gf - Gr)
                add_A(n1, n2, -af * Gf)
                add_A(n1, n1, Gr)
                add_z(n1, -(af * IeqF - IeqR))

                # Emitter (n2)
                add_A(n2, n0, ar * Gr - Gf)
                add_A(n2, n1, -ar * Gr)
                add_A(n2, n2, Gf)
                add_z(n2, -(ar * IeqR - IeqF))

        try:
            x = np.linalg.solve(A, z)
        except np.linalg.LinAlgError:
            return {"status": "error", "message": "Singular Matrix (Check for short circuits)"}

        new_V = np.zeros(num_nodes + 1)
        new_V[1:] = x[:num_nodes]

        # Check convergence with damping
        converged = np.max(np.abs(new_V - prev_V)) < 1e-4
        prev_V = prev_V + (new_V - prev_V) * 0.4

        for i, _ in diodes:
            new_Vd = new_V[node_map.get(f"{i}_0", 0)] - new_V[node_map.get(f"{i}_1", 0)]
            if abs(new_Vd - Vd_guess[i]) > 1e-4:
                converged = False
            Vd_guess[i] = Vd_guess[i] + (new_Vd - Vd_guess[i]) * 0.25

        for i, _ in npns:
            new_vbe = new_V[node_map.get(f"{i}_0", 0)] - new_V[node_map.get(f"{i}_2", 0)]
            new_vbc = new_V[node_map.get(f"{i}_0", 0)] - new_V[node_map.get(f"{i}_1", 0)]
            if abs(new_vbe - Vbe_guess[i]) > 1e-4 or abs(new_vbc - Vbc_guess[i]) > 1e-4:
                converged = False
            Vbe_guess[i] = Vbe_guess[i] + (new_vbe - Vbe_guess[i]) * 0.25
            Vbc_guess[i] = Vbc_guess[i] + (new_vbc - Vbc_guess[i]) * 0.25
        for i, _ in ideal_diodes:
            v_drop = new_V[node_map.get(f"{i}_0", 0)] - new_V[node_map.get(f"{i}_1", 0)]
            if ideal_state[i] and v_drop < -1e-9:
                # Reverse current detected while ON -> switch OFF
                ideal_state[i] = False
                converged = False
            elif not ideal_state[i] and v_drop > 1e-6:
                # Forward voltage detected while OFF -> switch ON
                ideal_state[i] = True
                converged = False

        if converged:
            break

    # 3. Read Meters & LED States
    readings, states = {}, {}
    for i, comp in enumerate(components):
        n0 = node_map.get(f"{i}_0", 0)
        n1 = node_map.get(f"{i}_1", 0)

        if comp['type'] == 'Voltmeter':
            # Only show a reading if BOTH terminals are actually wired
            if len(adj_list[f"{i}_0"]) == 0 or len(adj_list[f"{i}_1"]) == 0:
                continue
            v_val = prev_V[n0] - prev_V[n1]
            if abs(v_val) < 1e-4: v_val = 0.0
            readings[str(i)] = f"{v_val:.3f}V"
        elif comp['type'] == 'Ammeter':
            i_val = -x[ammeter_indices[i]]  # Positive when current enters + (n0) and leaves - (n1)
            if abs(i_val) < 1e-6: i_val = 0.0
            readings[str(i)] = f"{i_val:.4f}A"
        elif comp['type'] == 'LED':
            v_drop = prev_V[n0] - prev_V[n1]
            states[str(i)] = bool(v_drop > (float(comp['value']) * 0.75))

    return {"status": "success", "readings": readings, "states": states}