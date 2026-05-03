"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var AppService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppService = void 0;
const common_1 = require("@nestjs/common");
const child_process_1 = require("child_process");
const argv = process.argv.slice(2);
const arg = (k, d) => {
    const i = argv.indexOf(`--${k}`);
    return i !== -1 ? argv[i + 1] : d;
};
const WIDTH = +arg('width', '1280');
const HEIGHT = +arg('height', '720');
const FPS = +arg('fps', '30');
const QUALITY = +arg('quality', '85');
let cameraSettings = {
    brightness: 0.0,
    contrast: 1.0,
    saturation: 1.0,
    sharpness: 1.0,
    denoise: 'auto',
    exposure: 'normal',
    vflip: false,
    hflip: false,
};
let AppService = AppService_1 = class AppService {
    logger = new common_1.Logger(AppService_1.name);
    cors() {
        return {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, OPTIONS',
        };
    }
    getHello() {
        return 'Camera Server is running!';
    }
    detectCmd() {
        for (const c of ['rpicam-vid', 'libcamera-vid']) {
            try {
                (0, child_process_1.execSync)(`which ${c}`, { stdio: 'ignore' });
                return c;
            }
            catch (_) { }
        }
        return null;
    }
    parseFrames(chunk, buf, onFrame) {
        buf = Buffer.concat([buf, chunk]);
        let s = -1;
        for (let i = 0; i < buf.length - 1; i++) {
            if (buf[i] === 0xff && buf[i + 1] === 0xd8)
                s = i;
            if (buf[i] === 0xff && buf[i + 1] === 0xd9 && s !== -1) {
                onFrame(buf.slice(s, i + 2));
                buf = buf.slice(i + 2);
                i = -1;
                s = -1;
            }
        }
        return buf;
    }
    getCameraStream(req, res) {
        const CAM_CMD = this.detectCmd();
        if (!CAM_CMD) {
            this.logger.warn('❌ No camera command found. Sending 503.');
            res.writeHead(503, this.cors());
            res.end('Camera command (rpicam-vid / libcamera-vid) not found on this system.');
            return;
        }
        this.logger.log(`✅ Starting camera stream using: ${CAM_CMD}`);
        res.writeHead(200, {
            ...this.cors(),
            'Content-Type': 'multipart/x-mixed-replace; boundary=--FRAME',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
        });
        const args = [
            '-t', '0',
            '--codec', 'mjpeg',
            '--nopreview',
            '--width', String(WIDTH),
            '--height', String(HEIGHT),
            '--framerate', String(FPS),
            '--quality', String(QUALITY),
            '--brightness', String(cameraSettings.brightness),
            '--contrast', String(cameraSettings.contrast),
            '--saturation', String(cameraSettings.saturation),
            '--sharpness', String(cameraSettings.sharpness),
            '--denoise', cameraSettings.denoise,
            '--exposure', cameraSettings.exposure,
            '-o', '-',
        ];
        if (cameraSettings.vflip)
            args.push('--vflip');
        if (cameraSettings.hflip)
            args.push('--hflip');
        const proc = (0, child_process_1.spawn)(CAM_CMD, args);
        let buf = Buffer.alloc(0);
        proc.stdout.on('data', (chunk) => {
            buf = this.parseFrames(chunk, buf, (frame) => {
                try {
                    res.write(`--FRAME\r\nContent-Type: image/jpeg\r\nContent-Length: ${frame.length}\r\n\r\n`);
                    res.write(frame);
                    res.write('\r\n');
                }
                catch (err) {
                    this.logger.error('Stream write error', err);
                    proc.kill();
                }
            });
        });
        proc.stderr.on('data', (data) => {
            this.logger.error(`Camera process error: ${data.toString()}`);
        });
        proc.on('close', (code) => {
            this.logger.log(`Camera process closed with code ${code}`);
        });
        req.on('close', () => {
            this.logger.log('[MJPEG] Client disconnected');
            proc.kill();
        });
    }
};
exports.AppService = AppService;
exports.AppService = AppService = AppService_1 = __decorate([
    (0, common_1.Injectable)()
], AppService);
//# sourceMappingURL=app.service.js.map