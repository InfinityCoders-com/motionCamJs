"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var AppService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppService = void 0;
const common_1 = require("@nestjs/common");
const child_process_1 = require("child_process");
const os = __importStar(require("os"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const argv = process.argv.slice(2);
const arg = (k, d) => {
    const i = argv.indexOf(`--${k}`);
    return i !== -1 ? argv[i + 1] : d;
};
const WIDTH = +arg('width', '1280');
const HEIGHT = +arg('height', '720');
const FPS = +arg('fps', '15');
const QUALITY = +arg('quality', '50');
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
    cameraProc = null;
    motionProc = null;
    recordingProc = null;
    clients = new Set();
    lastMotionFrame = null;
    isRecording = false;
    stopRecordingTimeout = null;
    buffer = Buffer.alloc(0);
    onModuleInit() {
        this.ensureRecordingsDir();
        this.startCamera();
    }
    onModuleDestroy() {
        this.stopCamera();
    }
    ensureRecordingsDir() {
        const dir = path.join(process.cwd(), 'recordings');
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
    }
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
                const cmd = os.platform() === 'win32' ? 'where' : 'which';
                (0, child_process_1.execSync)(`${cmd} ${c}`, { stdio: 'ignore' });
                return c;
            }
            catch (_) { }
        }
        try {
            (0, child_process_1.execSync)('ffmpeg -version', { stdio: 'ignore' });
            return 'ffmpeg';
        }
        catch (_) { }
        return null;
    }
    parseFrames(chunk, buf, onFrame) {
        let data = buf.length === 0 ? chunk : Buffer.concat([buf, chunk]);
        const startTag = Buffer.from([0xff, 0xd8]);
        const endTag = Buffer.from([0xff, 0xd9]);
        let startIndex = data.indexOf(startTag);
        while (startIndex !== -1) {
            const endIndex = data.indexOf(endTag, startIndex + 2);
            if (endIndex !== -1) {
                onFrame(data.slice(startIndex, endIndex + 2));
                data = data.slice(endIndex + 2);
                startIndex = data.indexOf(startTag);
            }
            else {
                break;
            }
        }
        if (data.length > 5000000) {
            this.logger.warn('Buffer limit exceeded, clearing to prevent memory leak');
            data = Buffer.alloc(0);
        }
        return data;
    }
    startCamera() {
        const CAM_CMD = this.detectCmd();
        if (!CAM_CMD) {
            this.logger.error('❌ No camera command found (rpicam-vid / libcamera-vid / ffmpeg).');
            return;
        }
        this.logger.log(`✅ Starting camera stream using: ${CAM_CMD}`);
        let args = [];
        if (CAM_CMD === 'ffmpeg') {
            const platform = os.platform();
            let inputArgs = [];
            if (platform === 'darwin') {
                inputArgs = ['-f', 'avfoundation', '-pix_fmt', 'uyvy422', '-framerate', '30', '-i', '0'];
            }
            else if (platform === 'linux') {
                inputArgs = ['-f', 'v4l2', '-i', '/dev/video0'];
            }
            else if (platform === 'win32') {
                inputArgs = ['-f', 'dshow', '-i', 'video=Integrated Camera'];
            }
            args = [
                '-loglevel', 'error',
                ...inputArgs,
                '-vf', `fps=${FPS},scale=${WIDTH}:${HEIGHT}`,
                '-c:v', 'mjpeg',
                '-q:v', '3',
                '-f', 'image2pipe',
                '-',
            ];
        }
        else {
            args = [
                '-t', '0', '--codec', 'mjpeg', '--nopreview',
                '--width', String(WIDTH), '--height', String(HEIGHT),
                '--framerate', String(FPS), '--quality', String(QUALITY),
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
        }
        this.cameraProc = (0, child_process_1.spawn)(CAM_CMD, args);
        this.initMotionDetection();
        this.cameraProc.stdout.on('data', (chunk) => {
            this.buffer = this.parseFrames(chunk, this.buffer, (frame) => {
                this.broadcastFrame(frame);
            });
        });
        this.cameraProc.stderr.on('data', (data) => {
            this.logger.error(`Camera process error: ${data.toString()}`);
        });
        this.cameraProc.on('close', (code) => {
            this.logger.warn(`Camera process closed with code ${code}. Restarting in 5s...`);
            this.stopCamera();
            setTimeout(() => this.startCamera(), 5000);
        });
    }
    stopCamera() {
        if (this.cameraProc)
            this.cameraProc.kill();
        if (this.motionProc)
            this.motionProc.kill();
        this.stopRecording();
        this.cameraProc = null;
        this.motionProc = null;
    }
    initMotionDetection() {
        this.motionProc = (0, child_process_1.spawn)('ffmpeg', [
            '-f', 'mjpeg', '-i', '-',
            '-vf', 'fps=2,scale=32:24,format=gray',
            '-f', 'rawvideo', '-'
        ]);
        const frameSize = 32 * 24;
        let motionBuffer = Buffer.alloc(0);
        this.motionProc.stdout.on('data', (chunk) => {
            motionBuffer = Buffer.concat([motionBuffer, chunk]);
            while (motionBuffer.length >= frameSize) {
                const currentFrame = motionBuffer.slice(0, frameSize);
                motionBuffer = motionBuffer.slice(frameSize);
                if (this.lastMotionFrame) {
                    this.detectMotion(this.lastMotionFrame, currentFrame);
                }
                this.lastMotionFrame = currentFrame;
            }
        });
        this.motionProc.on('error', (err) => this.logger.error('Motion process error', err));
    }
    detectMotion(prev, curr) {
        let diff = 0;
        for (let i = 0; i < prev.length; i++) {
            if (Math.abs(prev[i] - curr[i]) > 35) {
                diff++;
            }
        }
        if (diff > 40) {
            this.handleMotion();
        }
    }
    handleMotion() {
        if (this.stopRecordingTimeout) {
            clearTimeout(this.stopRecordingTimeout);
            this.stopRecordingTimeout = null;
        }
        if (!this.isRecording) {
            this.startRecording();
        }
        this.stopRecordingTimeout = setTimeout(() => {
            this.stopRecording();
        }, 5000);
    }
    startRecording() {
        if (this.isRecording)
            return;
        this.isRecording = true;
        const filename = path.join(process.cwd(), 'recordings', `motion_${new Date().toISOString().replace(/[:.]/g, '-')}.mp4`);
        this.logger.log(`🔴 Motion detected! Recording to: ${filename}`);
        this.recordingProc = (0, child_process_1.spawn)('ffmpeg', [
            '-f', 'mjpeg', '-r', String(FPS), '-i', '-',
            '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
            filename
        ]);
        this.recordingProc.on('error', (err) => {
            this.logger.error('Recording process error', err);
            this.isRecording = false;
        });
    }
    stopRecording() {
        if (!this.isRecording)
            return;
        this.logger.log('⬜ Motion stopped. Saving recording...');
        this.isRecording = false;
        if (this.recordingProc) {
            this.recordingProc.stdin.end();
            this.recordingProc = null;
        }
    }
    broadcastFrame(frame) {
        const header = Buffer.from(`--FRAME\r\nContent-Type: image/jpeg\r\nContent-Length: ${frame.length}\r\n\r\n`);
        const footer = Buffer.from('\r\n');
        const data = Buffer.concat([header, frame, footer]);
        for (const client of this.clients) {
            try {
                client.write(data);
            }
            catch (err) {
                this.clients.delete(client);
            }
        }
        if (this.motionProc && this.motionProc.stdin.writable) {
            this.motionProc.stdin.write(frame);
        }
        if (this.isRecording && this.recordingProc && this.recordingProc.stdin.writable) {
            this.recordingProc.stdin.write(frame);
        }
    }
    getCameraStream(req, res) {
        if (!this.cameraProc) {
            res.writeHead(503, this.cors());
            res.end('Camera not initialized.');
            return;
        }
        res.writeHead(200, {
            ...this.cors(),
            'Content-Type': 'multipart/x-mixed-replace; boundary=--FRAME',
            'Cache-Control': 'no-store, no-cache, must-revalidate, pre-check=0, post-check=0, max-age=0',
            'Pragma': 'no-cache',
            'Expires': '0',
            'Connection': 'keep-alive',
        });
        this.clients.add(res);
        req.on('close', () => {
            this.clients.delete(res);
        });
    }
};
exports.AppService = AppService;
exports.AppService = AppService = AppService_1 = __decorate([
    (0, common_1.Injectable)()
], AppService);
//# sourceMappingURL=app.service.js.map