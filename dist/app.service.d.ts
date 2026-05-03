import { OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Request, Response } from 'express';
export declare class AppService implements OnModuleInit, OnModuleDestroy {
    private readonly logger;
    private cameraProc;
    private motionProc;
    private recordingProc;
    private clients;
    private lastMotionFrame;
    private isRecording;
    private stopRecordingTimeout;
    private buffer;
    onModuleInit(): void;
    onModuleDestroy(): void;
    private ensureRecordingsDir;
    cors(): {
        'Access-Control-Allow-Origin': string;
        'Access-Control-Allow-Methods': string;
    };
    getHello(): string;
    detectCmd(): string | null;
    parseFrames(chunk: Buffer, buf: Buffer, onFrame: (frame: Buffer) => void): Buffer;
    startCamera(): void;
    stopCamera(): void;
    private initMotionDetection;
    private detectMotion;
    private handleMotion;
    private startRecording;
    private stopRecording;
    private broadcastFrame;
    getCameraStream(req: Request, res: Response): void;
}
