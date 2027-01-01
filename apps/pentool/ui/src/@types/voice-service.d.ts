declare module '$service_proxy' {
    export default class Service {
        connect(uri: string): boolean;
        disconnect(): void;
        isConnected(): boolean;
        on(name: string, listener: (result: unknown) => void): unknown;
        sendCommand(name: string, options: Record<string, unknown>): void;
    }
}
