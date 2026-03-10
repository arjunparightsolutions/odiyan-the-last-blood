export default class HeroRender {
    constructor() {
        // Verlet Cloak Setup
        this.cloakPoints = [];
        this.numPoints = 6;
        this.gap = 8;
        for (let i = 0; i < this.numPoints; i++) {
            this.cloakPoints.push({ x: 0, y: 0, oldx: 0, oldy: 0 });
        }
        this.time = 0;
    }

    update(dt, x, y, vx, vy) {
        this.time += dt * 0.01;

        // Update Cloak Physics (Verlet)
        // Pin point 0 to shoulder offset
        const facing = Math.sign(vx) || 1;
        const shoulderX = x + 15 - (facing * 5); // Behind shoulder
        const shoulderY = y + 15;

        const p0 = this.cloakPoints[0];
        p0.x = shoulderX;
        p0.y = shoulderY;

        const wind = -vx * 0.8;
        const gravity = 0.5;
        const noise = Math.sin(this.time) * 2; // Flutter

        for (let i = 1; i < this.numPoints; i++) {
            const p = this.cloakPoints[i];
            const pPrev = this.cloakPoints[i - 1];

            const velX = (p.x - p.oldx) * 0.9 + (wind * 0.2); // Wind influence
            const velY = (p.y - p.oldy) * 0.9;

            p.oldx = p.x;
            p.oldy = p.y;

            p.x += velX;
            p.y += velY + gravity + (i === this.numPoints - 1 ? noise : 0); // Tip flutter

            // Floor Constraint
            if (p.y > 600) p.y = 600;
        }

        // Constraints
        for (let k = 0; k < 5; k++) {
            for (let i = 1; i < this.numPoints; i++) {
                const pA = this.cloakPoints[i - 1];
                const pB = this.cloakPoints[i];
                const dx = pB.x - pA.x;
                const dy = pB.y - pA.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist === 0) continue;
                const diff = dist - this.gap;
                const percent = diff / dist / 2;
                const offsetX = dx * percent;
                const offsetY = dy * percent;

                if (i > 1) {
                    pA.x += offsetX;
                    pA.y += offsetY;
                }
                pB.x -= offsetX;
                pB.y -= offsetY;
            }
        }
    }

    draw(ctx, x, y, width, height, direction, vx, isMoving) {
        ctx.save();

        // Lean Transformation
        // Shear/Rotate based on speed
        const speed = Math.abs(vx);
        const lean = Math.min(speed * 0.05, 0.4) * direction;

        // Pivot at feet
        const centerX = x + width / 2;
        const bottomY = y + height;

        ctx.translate(centerX, bottomY);
        ctx.rotate(lean);
        ctx.translate(-centerX, -bottomY);

        // --- DRAW CLOAK (Filled Polygon) ---
        // We draw this first so it's behind the body
        ctx.fillStyle = '#0a0a0a'; // Slightly lighter black
        ctx.beginPath();
        // Top Edge
        ctx.moveTo(this.cloakPoints[0].x, this.cloakPoints[0].y);
        for (let i = 1; i < this.numPoints; i++) {
            // Quadratic for smoothness
            const p0 = this.cloakPoints[i - 1];
            const p1 = this.cloakPoints[i];
            const mx = (p0.x + p1.x) / 2;
            const my = (p0.y + p1.y) / 2;
            ctx.quadraticCurveTo(p0.x, p0.y, mx, my);
            // ctx.lineTo(p.x, p.y);
        }
        ctx.lineTo(this.cloakPoints[this.numPoints - 1].x, this.cloakPoints[this.numPoints - 1].y);

        // Bottom Edge (Thickness)
        // Trace back with offset
        for (let i = this.numPoints - 1; i >= 0; i--) {
            const p = this.cloakPoints[i];
            ctx.lineTo(p.x, p.y + (i * 3) + 5); // Tapering thickness
        }
        ctx.closePath();
        ctx.fill();


        // --- DRAW POLYGON BODY ---
        ctx.fillStyle = '#000000';

        // 1. Legs (Solid Shape)
        ctx.beginPath();
        // Hip center
        ctx.moveTo(centerX, y + 35);
        // Left Foot
        const stride = isMoving ? Math.sin(this.time * 20) * 15 : 0;
        ctx.lineTo(centerX + 10 + stride, bottomY);
        ctx.lineTo(centerX + stride, bottomY); // Foot width
        // Crotch
        ctx.lineTo(centerX, y + 40);
        // Right Foot
        ctx.lineTo(centerX - stride, bottomY);
        ctx.lineTo(centerX - 10 - stride, bottomY);
        // Back to Hip
        ctx.lineTo(centerX, y + 35);
        ctx.fill();

        // 2. Torso (Tapered)
        ctx.beginPath();
        ctx.moveTo(centerX - 8, y + 15); // Shoulders
        ctx.lineTo(centerX + 8, y + 15);
        ctx.lineTo(centerX + 5, y + 35); // Waist
        ctx.lineTo(centerX - 5, y + 35);
        ctx.fill();

        // 3. Head & Cowl
        ctx.beginPath();
        // Cowl shape (Water drop / Hood)
        ctx.arc(centerX + (lean * 10), y + 10, 10, Math.PI, 0); // Top of hood
        ctx.bezierCurveTo(
            centerX + 12 + (lean * 10), y + 15,
            centerX + 12 + (lean * 10), y + 25,
            centerX, y + 18 // Chin
        );
        ctx.bezierCurveTo(
            centerX - 12 + (lean * 10), y + 25,
            centerX - 12 + (lean * 10), y + 15,
            centerX - 10 + (lean * 10), y + 10
        );
        ctx.fill();

        // 4. Slitted Glowing Eye
        ctx.fillStyle = '#00FFFF';
        ctx.shadowColor = '#00FFFF';
        ctx.shadowBlur = 10;

        // Eye Position (Affected by lean)
        const eyeX = centerX + (direction * 4) + (lean * 15);
        const eyeY = y + 8;

        ctx.beginPath();
        // Sharp triangle slit
        ctx.moveTo(eyeX - 3, eyeY);
        ctx.lineTo(eyeX + 3, eyeY - 2);
        ctx.lineTo(eyeX, eyeY + 2);
        ctx.fill();

        ctx.restore();
    }
}
