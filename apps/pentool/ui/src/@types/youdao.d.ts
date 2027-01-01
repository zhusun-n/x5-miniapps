declare module 'global' {
    export class Global {
        startTextEdit(options: string): string;
        textEditFinished: {
            on(callback: (id: string, data: string) => void): unknown;
            off(token: unknown): void;
        };
    }
    const device: { Global: typeof Global };
    export default device;
}
