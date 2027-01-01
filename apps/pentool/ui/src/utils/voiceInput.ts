import Service from '$service_proxy';

export type VoiceState = {
    phase: 'idle' | 'opening' | 'warming' | 'recording' | 'pausing' | 'paused' | 'resuming' | 'finishing' | 'error';
    seconds: number;
    text: string;
};
export const voiceState = (): VoiceState => ({phase:'idle',seconds:0,text:''});

export function listen(state: VoiceState, insert: (text:string) => void) {
    let closed = false;
    let active: ReturnType<typeof capture> | undefined;
    const completedIds = new Set<string>();
    state.text = '';

    function finish(cancelled = false) {
        if (closed) return;
        closed = true;
        active?.close();
        active = undefined;
        const text = state.text.trim();
        state.phase = cancelled || text ? 'idle' : 'error';
        state.text = '';
        if (!cancelled && text) insert(text);
    }
    function start() {
        if (closed || active) return;
        state.phase = 'opening';
        try {
            active = capture(state, completedIds, () => {
                if (closed) return;
                active = undefined;
                if (state.phase === 'finishing') return finish();
                if (state.phase === 'resuming') return start();
                state.phase = state.phase === 'pausing' || state.text ? 'paused' : 'error';
            });
            active.open();
        } catch {
            active?.close();
            active = undefined;
            state.phase = state.text ? 'paused' : 'error';
        }
    }
    function toggle() {
        if (closed) return;
        if (state.phase === 'paused') return start();
        if (state.phase === 'pausing') {
            state.phase = 'resuming';
        } else if (state.phase === 'resuming') {
            state.phase = 'pausing';
        } else if (state.phase === 'recording' || state.phase === 'warming' || state.phase === 'opening') {
            state.phase = 'pausing';
            active?.stop();
        }
    }
    function end() {
        if (closed || state.phase === 'finishing') return;
        if (!active) return finish();
        state.phase = 'finishing';
        active.stop();
    }
    start();
    return { toggle, end, cancel: () => finish(true) };
}

// Each start gets its own segment IDs. Keep previous takes outside the mutable transcript.
function capture(state: VoiceState, completedIds: Set<string>, done: () => void) {
    const prefix = state.text;
    const service = new Service();
    let closed = false, recording = false, draining = false;
    let poll = 0, deadline = 0, drain = 0, warmup = 0;
    const limit = 60;
    const type = 'shortzy';
    let request = '';
    const segments = new Map<number,string>();
    const committed = new Set<number>();
    function stopMic() {
        if (!recording) return;
        recording = false;
        try { service.sendCommand('stopSpeech',{speechType:type, saveAudioFileName:'',anyThing:'PenToolEnd'}); }
        catch { /* Already disconnected. */ }
    }
    function close() {
        if (closed) return;
        closed = true;
        clearInterval(poll);
        clearTimeout(deadline);
        clearTimeout(drain);
        clearTimeout(warmup);
        stopMic();
        if (request) completedIds.add(request);
        try { service.disconnect(); } catch { /* Already disconnected. */ }
    }
    function complete() {
        if (closed) return;
        close();
        done();
    }
    function waitForTail(ms: number) {
        clearTimeout(drain);
        drain = setTimeout(complete, ms);
    }
    function stop() {
        if (closed || draining) return;
        if (state.phase !== 'finishing') state.phase = 'pausing';
        if (!recording) return complete();
        draining = true;
        clearTimeout(warmup);
        clearInterval(poll);
        clearTimeout(deadline);
        deadline = setTimeout(complete, 4000);
        stopMic();
    }
    function receive(value: unknown) {
        if (closed || (!recording && !draining)) return;
        let obj: any = value;
        try { if (typeof value==='string') obj=JSON.parse(value); } catch { return; }
        if (!obj || typeof obj !== 'object' || completedIds.has(obj.requestId)) return;
        if (obj.action==='started') {
            if (recording && !segments.size) request = obj.requestId || '';
            else if (draining) waitForTail(850);
            return;
        }
        if (request && obj.requestId && request!==obj.requestId) return;
        if (obj.action==='recognition' && obj.requestId) request = obj.requestId;
        const parts = Array.isArray(obj.result) ? obj.result : [obj.result || obj];
        let updated = false;
        for (const [index, part] of parts.entries()) {
            const st = part?.st || part;
            if (typeof st?.sentence !== 'string' || !st.sentence.trim()) continue;
            const seq = Number(part.seg_id ?? part.segId ?? index);
            const id = Number.isFinite(seq) ? seq : index;
            const final = st.partial === false || st.partial === 'false' || st.partial === 0;
            if (!final && committed.has(id)) continue;
            if (final) committed.add(id);
            segments.set(id, st.sentence);
            updated = true;
        }
        if (updated) {
            state.text = prefix + Array.from(segments.keys()).sort((a,b) => a-b).map(i => segments.get(i)).join('');
            if (draining) waitForTail(committed.size === segments.size ? 1200 : 2300);
        }
        if (obj.action==='end' || obj.action==='finished' || obj.action==='error') {
            if (recording) stop();
            if (!closed) waitForTail(1200);
        }
    }
    function connected() {
        if (closed || state.phase!=='opening') return;
        try {
            if (!service.isConnected()) return;
            clearInterval(poll);
            clearTimeout(deadline);
            state.seconds = limit;
            state.phase = 'warming';
            warmup = setTimeout(() => {
                if (!closed && recording) state.phase = 'recording';
            }, 1100);
            recording = true;
            deadline = setTimeout(stop,limit*1000);
            poll = setInterval(() => { if (state.seconds>0) state.seconds--; }, 1000);
            service.sendCommand('startSpeech',{speechType:type,anyThing:'PenToolStart'});
        } catch { complete(); }
    }
    function open() {
        service.on('shortAsrResultChanged',receive);
        service.connect('falcon://8001670668055425/record-service');
        poll = setInterval(connected,100);
        deadline = setTimeout(complete,3500);
    }
    return {open, close, stop};
}
