import device from 'global';

// One listener per page. A result belongs only to the task started here.
export function createDictation() {
    const manager = new device.Global();
    let pending: { id: string; insert: (text: string) => void; failed: () => void } | undefined;
    const signal = manager.textEditFinished;
    const receive = (id: string, data: string) => {
        if (!pending || pending.id !== id) return;
        const current = pending;
        pending = undefined;
        try {
            const result = JSON.parse(data);
            if (result.editConfirmed === true && typeof result.text === 'string' && result.text.trim()) {
                current.insert(result.text);
            }
        } catch { current.failed(); }
    };
    const token = signal.on(receive);
    return {
        open(insert: (text: string) => void, failed: () => void) {
            // Keep existing text and credentials out of the system input window.
            const id = manager.startTextEdit(JSON.stringify({
                inputType: 'ZhCNPreferred', maxlength: 512, autofocus: true,
                showCursor: true, text: '', micInputVisible: true, isMicInputVisible: true
            }));
            if (!id) return failed();
            pending = {id, insert, failed};
        },
        dispose() {
            pending = undefined;
            try { signal.off(token); } catch { /* The framework may already have removed the page. */ }
        }
    };
}
