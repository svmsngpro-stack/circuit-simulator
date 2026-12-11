const canvas = document.getElementById('circuitCanvas');
const ctx = canvas.getContext('2d');

// --- 1. Component Class ---
class Component {
    constructor(x, y, type, value, unit) {
        this.x = x;
        this.y = y;
        this.width = 80;
        this.height = 40;
        this.type = type;
        this.value = value;
        this.unit = unit;
        this.isDragging = false;
        this.reading = null;
        this.isOn = false;
        this.isClosed = false; // Tracks switch state
        this.rotation = 0;     // 0, 90, 180, 270 degrees
        this.numTerminals =
            type === 'OpAmp' ? 5 :
            type === 'NPN' ? 3 :
            (type === 'VCC' || type === 'VEE' || type === 'GND') ? 1 : 2;
    }

    rotate() {
        this.rotation = (this.rotation + 90) % 360;
        // Keep center fixed while swapping bounding box dimensions
        const cx = this.x + this.width / 2;
        const cy = this.y + this.height / 2;
        const temp = this.width;
        this.width = this.height;
        this.height = temp;
        this.x = cx - this.width / 2;
        this.y = cy - this.height / 2;
    }

    getTerminalAbsolute(index) {
        const cx = this.x + this.width / 2;
        const cy = this.y + this.height / 2;
        const w = 80;
        const h = 40;

        // Offsets from center in unrotated (0°) orientation
       let dx, dy;
        if (this.numTerminals === 2) {
            dx = index === 0 ? -w / 2 : w / 2;
            dy = 0;
        } else if (this.type === 'VCC') {
            dx = 0; dy = h / 2; // Bottom pin
        } else if (this.type === 'VEE' || this.type === 'GND') {
            dx = 0; dy = -h / 2; // Top pin
        } else if (this.type === 'OpAmp') {
            if (index === 0) { dx = -w / 2; dy = -h * 0.25; }      // Inverting (-)
            else if (index === 1) { dx = -w / 2; dy = h * 0.25; }  // Non-Inverting (+)
            else if (index === 2) { dx = w / 2; dy = 0; }          // Output
            else if (index === 3) { dx = 0; dy = -h / 2; }         // V+ (Top)
            else { dx = 0; dy = h / 2; }                           // V- (Bottom)
        } else if (this.type === 'NPN') {
            if (index === 0) { dx = -w / 2; dy = 0; }              // Base
            else if (index === 1) { dx = w * 0.3; dy = -h / 2; }   // Collector
            else { dx = w * 0.3; dy = h / 2; }                     // Emitter
        }
        const rad = (this.rotation * Math.PI) / 180;
        return {
            x: cx + dx * Math.cos(rad) - dy * Math.sin(rad),
            y: cy + dx * Math.sin(rad) + dy * Math.cos(rad)
        };
    }

    draw(ctx) {
        const cx = this.x + this.width / 2;
        const cy = this.y + this.height / 2;

        // Native unrotated drawing frame centered at (cx, cy)
        const w = 80;
        const h = 40;
        const x0 = cx - w / 2;
        const y0 = cy - h / 2;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((this.rotation * Math.PI) / 180);
        ctx.translate(-cx, -cy);

        if (this.isDragging) {
            ctx.fillStyle = '#ffcccc';
            ctx.fillRect(x0, y0, w, h);
        }

        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        ctx.beginPath();

        // 1. Resistor (Zig-Zag)
        if (this.type === 'Resistor') {
            ctx.moveTo(x0, cy);
            ctx.lineTo(x0 + 15, cy);
            ctx.lineTo(x0 + 20, cy - 10);
            ctx.lineTo(x0 + 30, cy + 10);
            ctx.lineTo(x0 + 40, cy - 10);
            ctx.lineTo(x0 + 50, cy + 10);
            ctx.lineTo(x0 + 60, cy - 10);
            ctx.lineTo(x0 + 65, cy);
            ctx.lineTo(x0 + w, cy);
            ctx.stroke();
        }
        // 2. Battery (Parallel Plates)
        else if (this.type === 'Battery') {
            ctx.moveTo(x0, cy);
            ctx.lineTo(x0 + 35, cy);
            ctx.moveTo(x0 + 45, cy);
            ctx.lineTo(x0 + w, cy);
            ctx.stroke();

            // Negative Plate (Short & Thick)
            ctx.beginPath();
            ctx.lineWidth = 4;
            ctx.moveTo(x0 + 35, cy - 10);
            ctx.lineTo(x0 + 35, cy + 10);
            ctx.stroke();

            // Positive Plate (Long & Thin)
            ctx.beginPath();
            ctx.lineWidth = 2;
            ctx.moveTo(x0 + 45, cy - 20);
            ctx.lineTo(x0 + 45, cy + 20);
            ctx.stroke();

            ctx.fillStyle = '#000';
            ctx.font = 'bold 16px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('-', x0 + 20, cy - 15);
            ctx.fillText('+', x0 + 60, cy - 15);
        }
        // 3. Diode, Ideal Diode & LED
        else if (this.type === 'Diode' || this.type === 'LED' || this.type === 'IdealDiode') {
            ctx.moveTo(x0, cy);
            ctx.lineTo(x0 + 30, cy);
            ctx.moveTo(x0 + 50, cy);
            ctx.lineTo(x0 + w, cy);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(x0 + 30, cy - 15);
            ctx.lineTo(x0 + 50, cy);
            ctx.lineTo(x0 + 30, cy + 15);
            ctx.closePath();

            if (this.type === 'IdealDiode') {
                ctx.fillStyle = '#ffffff'; // Hollow triangle for Ideal Diode
                ctx.fill();
                ctx.strokeStyle = '#0d6efd';
                ctx.stroke();
            } else if (this.type === 'LED' && this.isOn) {
                ctx.fillStyle = '#ff0000';
                ctx.shadowColor = '#ff0000';
                ctx.shadowBlur = 12;
                ctx.fill();
                ctx.shadowBlur = 0;
            } else {
                ctx.fillStyle = this.type === 'LED' ? '#e83e8c' : '#000';
                ctx.fill();
            }

            // Cathode Bar
            ctx.beginPath();
            ctx.strokeStyle = this.type === 'IdealDiode' ? '#0d6efd' : '#000';
            ctx.moveTo(x0 + 50, cy - 15);
            ctx.lineTo(x0 + 50, cy + 15);
            ctx.stroke();
            ctx.strokeStyle = '#000';

            if (this.type === 'LED') {
                ctx.beginPath();
                ctx.moveTo(x0 + 55, cy - 15);
                ctx.lineTo(x0 + 65, cy - 25);
                ctx.moveTo(x0 + 45, cy - 15);
                ctx.lineTo(x0 + 55, cy - 25);
                ctx.stroke();
            }
        }
        // 4. NPN Transistor
        else if (this.type === 'NPN') {
            ctx.moveTo(x0, cy);
            ctx.lineTo(x0 + 30, cy);
            ctx.moveTo(x0 + 30, cy - 15);
            ctx.lineTo(x0 + 30, cy + 15);
            ctx.moveTo(x0 + 30, cy - 5);
            ctx.lineTo(x0 + 64, y0);
            ctx.moveTo(x0 + 30, cy + 5);
            ctx.lineTo(x0 + 64, y0 + h);
            ctx.stroke();

            // Emitter Arrow
            ctx.beginPath();
            ctx.moveTo(x0 + 55, cy + 12);
            ctx.lineTo(x0 + 64, y0 + h);
            ctx.lineTo(x0 + 48, cy + 20);
            ctx.fillStyle = '#000';
            ctx.fill();

            // Casing
            ctx.beginPath();
            ctx.arc(x0 + 45, cy, 22, 0, Math.PI * 2);
            ctx.stroke();
        }
        // 5. 5-Pin Op-Amp
        else if (this.type === 'OpAmp') {
            ctx.moveTo(x0 + 20, y0 + 4);
            ctx.lineTo(x0 + w, cy);
            ctx.lineTo(x0 + 20, y0 + h - 4);
            ctx.closePath();
            ctx.stroke();

            // Input & Power Leads
            ctx.beginPath();
            ctx.moveTo(x0, y0 + h * 0.25); ctx.lineTo(x0 + 20, y0 + h * 0.25); // -
            ctx.moveTo(x0, y0 + h * 0.75); ctx.lineTo(x0 + 20, y0 + h * 0.75); // +
            ctx.moveTo(cx, y0); ctx.lineTo(cx, y0 + 10);                       // V+
            ctx.moveTo(cx, y0 + h); ctx.lineTo(cx, y0 + h - 10);               // V-
            ctx.stroke();

            ctx.fillStyle = '#000';
            ctx.font = 'bold 11px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('-', x0 + 28, y0 + h * 0.25);
            ctx.fillText('+', x0 + 28, y0 + h * 0.75);
            ctx.fillText('V+', cx + 12, y0 + 6);
            ctx.fillText('V-', cx + 12, y0 + h - 6);
        }
        // 8. VCC
        else if (this.type === 'VCC') {
            ctx.moveTo(cx, y0 + h);
            ctx.lineTo(cx, y0 + 12);
            ctx.moveTo(cx - 12, y0 + 12);
            ctx.lineTo(cx + 12, y0 + 12);
            ctx.stroke();

            ctx.fillStyle = '#d63384';
            ctx.font = 'bold 11px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('VCC', cx, y0 + 4);
        }
        // 8b. -VEE
        else if (this.type === 'VEE') {
            ctx.moveTo(cx, y0);
            ctx.lineTo(cx, y0 + h - 12);
            ctx.moveTo(cx - 12, y0 + h - 12);
            ctx.lineTo(cx + 12, y0 + h - 12);
            ctx.stroke();

            ctx.fillStyle = '#0d6efd';
            ctx.font = 'bold 11px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('VEE', cx, y0 + h - 4);
        }
        // 9. GND
        else if (this.type === 'GND') {
            ctx.moveTo(cx, y0);
            ctx.lineTo(cx, cy);
            ctx.moveTo(cx - 14, cy); ctx.lineTo(cx + 14, cy);
            ctx.moveTo(cx - 9, cy + 6); ctx.lineTo(cx + 9, cy + 6);
            ctx.moveTo(cx - 4, cy + 12); ctx.lineTo(cx + 4, cy + 12);
            ctx.stroke();
        }
    
        // 6. Ammeter & Voltmeter
        else if (this.type === 'Ammeter' || this.type === 'Voltmeter') {
            ctx.moveTo(x0, cy);
            ctx.lineTo(x0 + 25, cy);
            ctx.moveTo(x0 + 55, cy);
            ctx.lineTo(x0 + w, cy);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(cx, cy, 15, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = '#000';
            ctx.font = 'bold 16px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(this.type === 'Ammeter' ? 'A' : 'V', cx, cy);

            // Polarity labels: + on left (n0), - on right (n1)
            ctx.font = 'bold 14px Arial';
            ctx.fillStyle = '#dc3545'; // Red +
            ctx.fillText('+', x0 + 12, cy - 12);
            ctx.fillStyle = '#000';    // Black -
            ctx.fillText('-', x0 + w - 12, cy - 12);
        }
        // 7. Switch
        else if (this.type === 'Switch') {
            ctx.moveTo(x0, cy);
            ctx.lineTo(x0 + 25, cy);

            if (this.isClosed) {
                ctx.moveTo(x0 + 25, cy);
                ctx.lineTo(x0 + 55, cy);
            } else {
                ctx.moveTo(x0 + 25, cy);
                ctx.lineTo(x0 + 50, cy - 15);
            }

            ctx.moveTo(x0 + 55, cy);
            ctx.lineTo(x0 + w, cy);
            ctx.stroke();

            ctx.fillStyle = '#000';
            ctx.beginPath();
            ctx.arc(x0 + 25, cy, 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(x0 + 55, cy, 3, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();

        // Value Label (Unrotated)
        if (this.value !== '' && this.unit !== '') {
            ctx.fillStyle = '#333';
            ctx.font = '12px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`${this.value}${this.unit}`, cx, this.y - 10);
        }

        // Red Connection Terminals
        ctx.fillStyle = '#ff0000';
        for (let i = 0; i < this.numTerminals; i++) {
            const pos = this.getTerminalAbsolute(i);
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, 4, 0, Math.PI * 2);
            ctx.fill();
        }

        // Live Meter Reading
        if (this.reading) {
            ctx.fillStyle = '#d9534f';
            ctx.font = 'bold 14px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(this.reading, cx, this.y + this.height + 15);
        }
    }
}

// --- 2. Initialize State ---
const components = [
    new Component(100, 100, 'Resistor', 100, 'Ω'),
    new Component(100, 250, 'Battery', 9, 'V')
];
let wires = [];
let dragOffsetX = 0;
let dragOffsetY = 0;
let activeComponent = null;
let selectedComponent = null;

let isDrawingWire = false;
let wireStartTerminal = null;
let currentMousePos = { x: 0, y: 0 };

// --- 3. Floating Action Menu (Rotate & Delete) ---
const floatingMenu = document.createElement('div');
floatingMenu.style.position = 'absolute';
floatingMenu.style.display = 'none';
floatingMenu.style.zIndex = '1000';
floatingMenu.style.gap = '5px';
document.body.appendChild(floatingMenu);

const rotateBtn = document.createElement('button');
rotateBtn.innerHTML = '↻ Rotate';
rotateBtn.style.padding = '4px 8px';
rotateBtn.style.background = '#17a2b8';
rotateBtn.style.color = '#fff';
rotateBtn.style.border = 'none';
rotateBtn.style.borderRadius = '4px';
rotateBtn.style.cursor = 'pointer';

const deleteBtn = document.createElement('button');
deleteBtn.innerHTML = '🗑 Delete';
deleteBtn.style.padding = '4px 8px';
deleteBtn.style.background = '#dc3545';
deleteBtn.style.color = '#fff';
deleteBtn.style.border = 'none';
deleteBtn.style.borderRadius = '4px';
deleteBtn.style.cursor = 'pointer';

floatingMenu.appendChild(rotateBtn);
floatingMenu.appendChild(deleteBtn);

floatingMenu.addEventListener('mousedown', (e) => e.stopPropagation());

function positionFloatingMenu(comp) {
    const rect = canvas.getBoundingClientRect();
    floatingMenu.style.left = (rect.left + comp.x + comp.width / 2 - 70) + 'px';
    floatingMenu.style.top = (rect.top + comp.y - 35) + 'px';
}

rotateBtn.addEventListener('click', () => {
    if (selectedComponent) {
        selectedComponent.rotate();
        positionFloatingMenu(selectedComponent);
        calculateCircuit();
        updateCanvas();
    }
});

deleteBtn.addEventListener('click', () => {
    if (selectedComponent) {
        const index = components.indexOf(selectedComponent);
        if (index > -1) components.splice(index, 1);

        wires = wires.filter(
            (wire) => wire.startComp !== selectedComponent && wire.endComp !== selectedComponent
        );

        selectedComponent = null;
        floatingMenu.style.display = 'none';

        calculateCircuit();
        updateCanvas();
    }
});

// --- 4. Collision & Geometry Helpers ---
function getClickedTerminal(x, y) {
    for (const comp of components) {
        for (let i = 0; i < comp.numTerminals; i++) {
            const pos = comp.getTerminalAbsolute(i);
            const dist = Math.hypot(pos.x - x, pos.y - y);
            if (dist < 8) return { comp, node: i };
        }
    }
    return null;
}

function getDistanceToWire(mouseX, mouseY, wire) {
    const p = { x: mouseX, y: mouseY };
    const v = wire.startComp.getTerminalAbsolute(wire.startNode);
    const w = wire.endComp.getTerminalAbsolute(wire.endNode);

    const lengthSquared = Math.pow(v.x - w.x, 2) + Math.pow(v.y - w.y, 2);
    if (lengthSquared === 0) return Math.hypot(p.x - v.x, p.y - v.y);

    let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / lengthSquared;
    t = Math.max(0, Math.min(1, t));

    const closest = { x: v.x + t * (w.x - v.x), y: v.y + t * (w.y - v.y) };
    return Math.hypot(p.x - closest.x, p.y - closest.y);
}

// --- 5. Rendering Logic ---
function drawGrid() {
    ctx.strokeStyle = '#e0e0e0';
    ctx.lineWidth = 1;
    for (let x = 0; x <= canvas.width; x += 20) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
    }
    for (let y = 0; y <= canvas.height; y += 20) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
    }
}

function updateCanvas() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawGrid();

    // Draw finalized wires (highlight red on hover)
    for (const wire of wires) {
        const start = wire.startComp.getTerminalAbsolute(wire.startNode);
        const end = wire.endComp.getTerminalAbsolute(wire.endNode);
        const isHovering = getDistanceToWire(currentMousePos.x, currentMousePos.y, wire) < 8;

        ctx.strokeStyle = isHovering ? '#dc3545' : '#000';
        ctx.lineWidth = isHovering ? 4 : 2;
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
    }

    // Draw wire in progress
    if (isDrawingWire && wireStartTerminal) {
        const start = wireStartTerminal.comp.getTerminalAbsolute(wireStartTerminal.node);
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(currentMousePos.x, currentMousePos.y);
        ctx.stroke();
    }

    for (const comp of components) comp.draw(ctx);
}

// --- 6. Canvas Mouse Interactions ---
canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return; // Left-click only
    const mouseX = e.offsetX;
    const mouseY = e.offsetY;

    const clickedTerminal = getClickedTerminal(mouseX, mouseY);
    if (clickedTerminal) {
        isDrawingWire = true;
        wireStartTerminal = clickedTerminal;
        return;
    }

    let clickedAComponent = false;
    for (let i = components.length - 1; i >= 0; i--) {
        const comp = components[i];
        if (
            mouseX >= comp.x && mouseX <= comp.x + comp.width &&
            mouseY >= comp.y && mouseY <= comp.y + comp.height
        ) {
            activeComponent = comp;
            activeComponent.isDragging = true;
            selectedComponent = comp;
            clickedAComponent = true;

            dragOffsetX = mouseX - comp.x;
            dragOffsetY = mouseY - comp.y;
            canvas.style.cursor = 'grabbing';

            floatingMenu.style.display = 'flex';
            positionFloatingMenu(comp);
            break;
        }
    }

    if (!clickedAComponent) {
        selectedComponent = null;
        floatingMenu.style.display = 'none';
    }
    updateCanvas();
});

canvas.addEventListener('mousemove', (e) => {
    currentMousePos = { x: e.offsetX, y: e.offsetY };

    if (activeComponent) {
        activeComponent.x = e.offsetX - dragOffsetX;
        activeComponent.y = e.offsetY - dragOffsetY;

        if (activeComponent === selectedComponent) {
            positionFloatingMenu(activeComponent);
        }
    }
    updateCanvas();
});

canvas.addEventListener('mouseup', (e) => {
    if (isDrawingWire) {
        const clickedTerminal = getClickedTerminal(e.offsetX, e.offsetY);
        if (
            clickedTerminal &&
            (clickedTerminal.comp !== wireStartTerminal.comp ||
                clickedTerminal.node !== wireStartTerminal.node)
        ) {
            wires.push({
                startComp: wireStartTerminal.comp,
                startNode: wireStartTerminal.node,
                endComp: clickedTerminal.comp,
                endNode: clickedTerminal.node
            });
            calculateCircuit();
        }
        isDrawingWire = false;
        wireStartTerminal = null;
    }

    if (activeComponent) {
        activeComponent.isDragging = false;
        activeComponent = null;
        canvas.style.cursor = 'grab';
    }
    updateCanvas();
});

// Right-click to delete a wire
canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const mouseX = e.offsetX;
    const mouseY = e.offsetY;

    for (let i = wires.length - 1; i >= 0; i--) {
        if (getDistanceToWire(mouseX, mouseY, wires[i]) < 8) {
            wires.splice(i, 1);
            calculateCircuit();
            updateCanvas();
            break;
        }
    }
});

// Double-click to toggle Switch or edit component values inline
canvas.addEventListener('dblclick', (e) => {
    const mouseX = e.offsetX;
    const mouseY = e.offsetY;

    for (let i = components.length - 1; i >= 0; i--) {
        const comp = components[i];
        if (
            mouseX >= comp.x && mouseX <= comp.x + comp.width &&
            mouseY >= comp.y && mouseY <= comp.y + comp.height
        ) {
            if (comp.type === 'Switch') {
                comp.isClosed = !comp.isClosed;
                calculateCircuit();
                updateCanvas();
            } else if (['Resistor', 'Battery', 'Diode', 'LED', 'NPN', 'VCC', 'VEE'].includes(comp.type)) {
                const input = document.createElement('input');
                input.type = 'number';
                input.step = 'any';
                input.value = comp.value;
                input.className = 'inline-input';

                const rect = canvas.getBoundingClientRect();
                input.style.left = (rect.left + comp.x + 10) + 'px';
                input.style.top = (rect.top + comp.y + 10) + 'px';

                document.body.appendChild(input);
                input.focus();
                input.select();

                const saveValue = () => {
                    const numericValue = parseFloat(input.value);
                    const allowNegative = ['VEE', 'VCC', 'Battery'].includes(comp.type);
                    if (!isNaN(numericValue) && (allowNegative || numericValue > 0)) {
                        comp.value = numericValue;
                        calculateCircuit();
                        updateCanvas();
                    }
                    if (input.parentNode) document.body.removeChild(input);
                };

                input.addEventListener('blur', saveValue);
                input.addEventListener('keydown', (evt) => {
                    if (evt.key === 'Enter') saveValue();
                });
            }
            break;
        }
    }
});

// --- 7. Backend Simulation Fetch ---
async function calculateCircuit() {
    if (wires.length < 2) {
        components.forEach((c) => {
            c.reading = null;
            c.isOn = false;
        });
        updateCanvas();
        return;
    }

    try {
        const response = await fetch('https://circuit-simulator-3vxi.onrender.com/simulate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ components, wires })
        });

        const result = await response.json();

        if (result.status === 'success') {
            for (let i = 0; i < components.length; i++) {
                components[i].reading = result.readings[i] || null;
                components[i].isOn =
                    result.states && result.states[i] !== undefined
                        ? result.states[i]
                        : false;
            }
        } else {
            console.warn(result.message);
            components.forEach((c) => {
                c.reading = null;
                c.isOn = false;
            });
        }

        updateCanvas();
    } catch (error) {
        console.error('Simulation failed:', error);
    }
}

// --- 8. Data Logging & Graphing (Sorted V-I Curve) ---
const ctxGraph = document.getElementById('graphCanvas').getContext('2d');
const tableBody = document.getElementById('tableBody');
let recordedData = [];

let circuitChart = new Chart(ctxGraph, {
    type: 'scatter',
    data: {
        datasets: [{
            label: 'Current (A)',
            data: recordedData,
            borderColor: '#dc3545',
            backgroundColor: 'rgba(220, 53, 69, 0.1)',
            borderWidth: 2,
            pointRadius: 4,
            showLine: true,
            fill: true
        }]
    },
    options: {
        responsive: true,
        scales: {
            x: {
                type: 'linear',
                title: { display: true, text: 'Voltage (V)' },
                min: 0
            },
            y: {
                title: { display: true, text: 'Current (A)' },
                beginAtZero: true
            }
        }
    }
});

document.getElementById('recordBtn').addEventListener('click', () => {
    const ammeter = components.find((c) => c.type === 'Ammeter');
    const voltmeter = components.find((c) => c.type === 'Voltmeter');
    const battery = components.find((c) => c.type === 'Battery');

    if (!ammeter || !ammeter.reading || !voltmeter || !voltmeter.reading) {
        alert('Please assemble a closed circuit with an Ammeter and Voltmeter first.');
        return;
    }

    const currentVal = parseFloat(ammeter.reading);
    const voltageVal = parseFloat(voltmeter.reading);
    const batteryVal = battery ? battery.value : '--';

    const row = document.createElement('tr');
    row.innerHTML = `<td>${batteryVal}</td><td>${voltageVal.toFixed(3)}</td><td>${currentVal.toFixed(4)}</td>`;
    tableBody.appendChild(row);

    recordedData.push({ x: voltageVal, y: currentVal });
    recordedData.sort((a, b) => a.x - b.x);
    circuitChart.update();
});

// --- 9. Toolbar Controls ---
function spawnComponent(type, value, unit) {
    const offset = (components.length * 15) % 150;
    components.push(new Component(50 + offset, 50 + offset, type, value, unit));
    updateCanvas();
}

document.getElementById('addResistorBtn').addEventListener('click', () => spawnComponent('Resistor', 100, 'Ω'));
document.getElementById('addBatteryBtn').addEventListener('click', () => spawnComponent('Battery', 9, 'V'));
document.getElementById('addAmmeterBtn').addEventListener('click', () => spawnComponent('Ammeter', 0, 'A'));
document.getElementById('addVoltmeterBtn').addEventListener('click', () => spawnComponent('Voltmeter', 0, 'V'));
document.getElementById('addDiodeBtn').addEventListener('click', () => spawnComponent('Diode', 0.7, 'Vf'));
document.getElementById('addLedBtn').addEventListener('click', () => spawnComponent('LED', 2.0, 'Vf'));
document.getElementById('addNpnBtn').addEventListener('click', () => spawnComponent('NPN', 100, 'β'));
document.getElementById('addOpampBtn').addEventListener('click', () => spawnComponent('OpAmp', '', ''));
document.getElementById('addSwitchBtn').addEventListener('click', () => spawnComponent('Switch', '', ''));
document.getElementById('addVccBtn').addEventListener('click', () => spawnComponent('VCC', 5, 'V'));
document.getElementById('addGndBtn').addEventListener('click', () => spawnComponent('GND', '', ''));
document.getElementById('addIdealDiodeBtn').addEventListener('click', () => spawnComponent('IdealDiode', 'Ideal', ''));
document.getElementById('addVeeBtn').addEventListener('click', () => spawnComponent('VEE', -15, 'V'));

document.getElementById('clearBtn').addEventListener('click', () => {
    components.length = 0;
    wires.length = 0;
    selectedComponent = null;
    floatingMenu.style.display = 'none';
    updateCanvas();
});

// --- 10. Export to CSV ---
document.getElementById('exportBtn').addEventListener('click', () => {
    let csvContent = 'data:text/csv;charset=utf-8,Battery (V),Voltage (V),Current (A)\n';
    const rows = document.querySelectorAll('#dataTable tr');
    for (let i = 1; i < rows.length; i++) {
        const cols = rows[i].querySelectorAll('td');
        const rowData = Array.from(cols).map((col) => col.innerText).join(',');
        csvContent += rowData + '\n';
    }

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'vi_characteristics.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
});

updateCanvas();
