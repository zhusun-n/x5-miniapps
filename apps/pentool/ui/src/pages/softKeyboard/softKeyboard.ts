// Copyright (C) 2025 Langning Chen
// 
// This file is part of miniapp.
// 
// miniapp is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
// 
// miniapp is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
// 
// You should have received a copy of the GNU General Public License
// along with miniapp.  If not, see <https://www.gnu.org/licenses/>.

import { IME, ScanInput } from 'langningchen';
import Editor from '../../editor/editor';
import { listen, voiceState } from '../../utils/voiceInput';
import { createDictation } from '../../utils/dictation';
import { defineComponent } from 'vue';
import { Candidate } from '../../@types/langningchen';

export type SoftKeyboardOption = { data: string; chinese?: boolean };
type Panel = 'letters' | 'digits' | 'symbols' | 'edit';
type Key = { slot: string; id: string; label: string; style: Record<string,string> };
const candidateWidth = (c:Candidate) => Math.min(414, Math.max(72, c.hanZi.length * 23 + 22));
const letters = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const digits = ['1234567890', '@#%+-=.:/', ',?!_()&'];
const symbols = ['[]{}<>|~^*', "'\";\\$" + String.fromCharCode(96) + '，。？', '！：、；《》…'];
const shortcuts: Record<string,string> = { 全选:'a', 剪切:'x', 复制:'c', 粘贴:'v', 撤销:'z', 重做:'y' };
const edits: Record<string,string> = { 左移:'ArrowLeft', 右移:'ArrowRight', 上移:'ArrowUp', 下移:'ArrowDown',
    行首:'Home', 行尾:'End', 选择:'Shift', 制表:'Tab', 后删:'Delete', 覆盖:'Insert' };

export default defineComponent({
    data() {
        return {
            repeatTimer: 0,
            voice: voiceState(), listener: null as ReturnType<typeof listen> | null,
            dictation: null as ReturnType<typeof createDictation> | null,
            $page: {} as FalconPage<SoftKeyboardOption>,
            editor: null as Editor | null,
            panel: 'letters' as Panel, chinese: false, caps: false,
            ready: false, loading: false, closed: false, notice: '',
            spelling: '', candidates: [] as Candidate[], page: 0,
        };
    },
    mounted() {
        this.editor = new Editor(44,1);
        this.editor.handleInput(this.$page.loadOptions.data || '');
        this.$page.$npage.setSupportBack(false);
        this.$page.$npage.on('backpressed',this.close);
        if (this.$page.loadOptions.chinese) this.enableChinese();
    },
    beforeDestroy() {
        this.stopRepeat();
        this.closed = true;
        this.cancelVoice();
        this.dictation?.dispose();
        this.$page.$npage.off('backpressed',this.close);
        if (this.editor?.scanEnabled) this.editor.pressKey('Scan');
    },
    computed: {
        preview(): string {
            if (this.notice) return this.notice;
            const e = this.editor;
            if (!e) return '';
            const { row,col } = e.cursor.pos;
            const lines = e.textBuffer.data;
            if (lines.length === 1 && !lines[0]) {
                if (this.loading) return '正在加载拼音词库…';
                if (this.spelling) return '点候选词上屏 · 点拼音保留字母';
                if (e.scanEnabled) return '扫描已开启，请用笔尖扫描';
                return this.chinese ? '输入拼音，点候选词或按空格' : '英文输入 · 点「中文」切换拼音';
            }
            const line = lines[row] || '';
            // Limit by display width, keeping the caret and its neighbours visible.
            let left = line.slice(0,col), right = line.slice(col);
            if (row > 0) left = lines[row-1].slice(-24) + ' [换行] ' + left;
            if (row+1 < lines.length) right += ' [换行] ' + lines[row+1].slice(0,24);
            let budget = 472, before = '', after = '';
            const cost = (c:string) => /[a-z0-9 .,]/.test(c) ? 14 : 24;
            for (const c of Array.from(left.slice(-44)).reverse()) {
                if (budget < cost(c) + (right ? 80 : 0)) break;
                budget -= cost(c);
                before = c + before;
            }
            for (const c of Array.from(right.slice(0,44))) {
                if (budget < cost(c)) break;
                budget -= cost(c);
                after += c;
            }
            return (before.length < left.length ? '…' : '') + before + '│' + after + (after.length < right.length ? '…' : '');
        },
        pages(): Candidate[][] {
            const pages: Candidate[][] = [];
            let used = 0;
            for (const c of this.candidates) {
                const size = candidateWidth(c);
                if (!used || used+size>414) { pages.push([]); used=0; }
                pages[pages.length-1].push(c);
                used += size;
            }
            return pages;
        },
        keys(): Key[] {
            const out: Key[] = [];
            const key = (id:string,label:string,x:number,y:number,w:number,h:number,bg='#273547',size=22) => {
                out.push({slot:x+'-'+y,id,label,style:{left:(32+x)+'px',top:y+'px',width:(w-4)+'px',height:h+'px',
                    lineHeight:h+'px',fontSize:size+'px',backgroundColor:bg}});
            };
            const blue = '#146b9c', muted = '#183149', green = '#08765b';
            key('Cancel','取消',0,5,94,43,muted);
            key('Done','完成',640,5,100,43,green);
            if (this.spelling) {
                key('Raw',(this.spelling.length>13?'…':'')+this.spelling.slice(-13),0,52,166,44,muted,18);
                const list = this.pages[this.page] || [];
                let x=166;
                const extra = Math.floor((414-list.reduce((v,c)=>v+candidateWidth(c),0))/(list.length||1));
                list.forEach((c,i)=>{
                    const w=candidateWidth(c)+extra;
                    key('pick'+i,c.hanZi,x,52,w,44,i===0 ? blue : '#283e53',22);
                    x+=w;
                });
                if (!list.length) key('RawHint',this.loading?'加载中…':'继续拼音 · 点左侧保留字母',166,52,414,44,muted,18);
                key('Prev','上页',580,52,80,44,this.page ? blue : muted,19);
                key('Next','下页',660,52,80,44,this.page+1<this.pages.length ? blue : muted,19);
            } else {
                const tabs = ['中文','英文','123','符号','编辑','扫描','语音','左移','右移'];
                const current = this.panel==='letters' ? (this.chinese?0:1) : this.panel==='digits'?2:this.panel==='symbols'?3:4;
                tabs.forEach((t,i)=>key(t,i===1 && current===1 ? (this.caps?'ABC':'abc') : t,i*82,52,i===8?84:82,44,
                    i===current?blue:i===6 || (i===5 && this.editor?.scanEnabled)?green:muted,20));
            }
            if (this.panel==='edit') {
                [['全选','剪切','复制','粘贴','撤销','重做'],['行首','上移','下移','行尾','选择','覆盖'],
                 ['制表','后删','Backspace','Space','Enter','返回']].forEach((row,r)=>row.forEach((id,i)=>{
                    const label=({Backspace:'删除',Space:'空格',Enter:'换行'} as Record<string,string>)[id] || id;
                    const active = id==='选择' && this.editor?.shiftPressed || id==='覆盖' && !this.editor?.insertMode;
                    key(id,label,i*123,100+r*50,123,46,active || id==='返回'?blue:muted);
                }));
            } else {
                const layout = this.panel==='letters' ? letters : this.panel==='digits' ? digits : symbols;
                layout.forEach((row,r)=>Array.from(row).forEach((c,i)=>{
                    const name=this.caps && !this.chinese && this.panel==='letters'?c.toUpperCase():c;
                    key(c,name,i*74,100+r*50,74,46,'#273547',26);
                }));
                key('Backspace','删除',666,150,74,46,'#68404a',20);
                key('Space',this.spelling?'选词':'空格',518,200,120,46,blue);
                key('Enter','换行',638,200,102,46,muted);
            }
            return out;
        }
    },
    methods: {
        onHide() { this.stopRepeat(); this.cancelVoice(); },
        stopRepeat() {
            clearTimeout(this.repeatTimer);
            this.repeatTimer = 0;
        },
        startKey(id: string) {
            this.stopRepeat();
            if (id !== 'Backspace' && id !== '后删') return;
            const composing = !!this.spelling;
            const erase = (first: boolean) => {
                if (this.closed || !this.editor || composing !== !!this.spelling) return;
                this.clicked(id);
                const pos = this.editor.cursor.pos;
                const lines = this.editor.textBuffer.data;
                if (composing ? !this.spelling : id === 'Backspace'
                    ? pos.row === 0 && pos.col === 0
                    : pos.row === lines.length - 1 && pos.col >= lines[pos.row].length) return;
                this.repeatTimer = setTimeout(() => erase(false), first ? 430 : 105);
            };
            erase(true);
        },
        cancelVoice() {
            this.listener?.cancel();
            this.listener = null;
            this.voice.phase = 'idle';
        },
        toggleVoice() { this.listener?.toggle(); },
        endVoice() { this.listener?.end(); },
        dictate() {
            if (this.voice.phase !== 'idle' && this.voice.phase !== 'error') return;
            const e = this.editor;
            if (!e || this.closed) return;
            if (e.scanEnabled) e.pressKey('Scan');
            const insert = (text: string) => {
                if (!this.closed) { e.handleInput(text); this.$forceUpdate(); }
            };
            try { this.listener = listen(this.voice, insert); }
            catch { this.voice.phase = 'error'; }
        },
        async enableChinese() {
            this.chinese=true;
            this.caps=false;
            if (this.ready || this.loading) return;
            this.loading=true;
            try {
                await IME.initialize();
                this.ready=true;
                if (!this.closed) this.compose(this.spelling);
            } catch {
                this.chinese=false;
                this.notice='词库不可用，点中文重试';
            } finally { this.loading=false; }
        },
        compose(s:string) {
            this.spelling=s;
            this.page=0;
            this.candidates = s && this.ready ? IME.getCandidates(s) : [];
        },
        choose(i:number) {
            const c=(this.pages[this.page] || [])[i];
            if (!c) return;
            this.editor!.handleInput(c.hanZi);
            this.compose(this.spelling.slice(c.pinyin.join('').length));
            if (c.hanZi.length===c.pinyin.length && c.hanZi.length<=6 && c.freq>0) {
                try { IME.updateWordFrequency(c.pinyin,c.hanZi); } catch { /* learning is optional */ }
            }
        },
        commit(): boolean {
            if (this.spelling && this.loading) return false;
            while (this.spelling && this.candidates.length) {
                const n=this.spelling.length;
                this.choose(0);
                if (n===this.spelling.length) break;
            }
            if (this.spelling) {
                this.editor!.handleInput(this.spelling);
                this.compose('');
            }
            return true;
        },
        close() {
            if (this.voice.phase !== 'idle') return this.cancelVoice();
            this.finish(true);
        },
        systemKeyboard() {
            this.cancelVoice();
            const e = this.editor;
            if (!e || this.closed) return;
            if (e.scanEnabled) e.pressKey('Scan');
            const failed = () => { this.notice='系统输入法不可用，请用拼音或扫描'; };
            try {
                if (!this.dictation) this.dictation=createDictation();
                this.dictation.open(text => {
                    if (!this.closed) { e.handleInput(text); this.$forceUpdate(); }
                }, failed);
            } catch { failed(); }
        },
        finish(save:boolean) {
            if (this.closed || !this.editor || (save && !this.commit())) return;
            this.stopRepeat();
            this.closed=true;
            try {
                $falcon.trigger('softKeyboard',save ? {value:this.editor.textBuffer.data.join('\n')} : {cancelled:true});
            } finally { this.$page.finish(); }
        },
        tapSlot(slot:string) {
            // A quick tap after switching panels must resolve against the new layout.
            const current = this.keys.find(k => k.slot===slot);
            // Touch-down already handled these keys. Ignore the synthetic click on release.
            if (current && !['Backspace','后删'].includes(current.id)) this.clicked(current.id);
        },
        clicked(id:string) {
            const e=this.editor;
            if (!e || this.closed) return;
            this.notice='';
            if (id==='Cancel' || id==='Done') return this.finish(id==='Done');
            if (id==='Prev') { this.page=Math.max(0,this.page-1); return; }
            if (id==='Next') { if (this.page+1<this.pages.length) this.page++; return; }
            if (id.startsWith('pick')) return this.choose(Number(id.slice(4)));
            if (id==='RawHint') return;
            if (id==='Raw') { e.handleInput(this.spelling); return this.compose(''); }
            if (id==='Backspace' && this.spelling) return this.compose(this.spelling.slice(0,-1));
            if (id==='Space' && this.spelling) {
                if (this.candidates.length) this.choose(0);
                else this.commit();
                return;
            }
            if (this.panel==='letters' && this.chinese && /^[a-z]$/.test(id)) {
                if (this.spelling.length>=64 && !this.commit()) return;
                return this.compose(this.spelling+id);
            }
            if (!this.commit()) return;
            if (id==='中文') { this.panel='letters'; return this.enableChinese(); }
            if (id==='英文') {
                this.caps = this.panel==='letters' && !this.chinese && !this.caps;
                this.chinese=false;
                this.panel='letters';
            } else if (id==='123') this.panel='digits';
            else if (id==='符号') this.panel='symbols';
            else if (id==='编辑') this.panel='edit';
            else if (id==='返回') this.panel='letters';
            else if (id==='扫描') e.pressKey('Scan');
            else if (id==='语音') this.dictate();
            else if (shortcuts[id]) { e.controlPressed=true; e.pressKey(shortcuts[id]); e.controlPressed=false; }
            else if (edits[id]) e.pressKey(edits[id]);
            else if (id==='Space') e.handleInput(' ');
            else if (id.length===1) e.handleInput(this.caps && this.panel==='letters' ? id.toUpperCase() : id);
            else e.pressKey(id);
            this.$forceUpdate();
        }
    }
});
