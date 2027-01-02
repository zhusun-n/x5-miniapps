import { defineComponent } from 'vue';
import { EdgeChat } from 'langningchen';
import { openSoftKeyboard } from '../../utils/softKeyboardUtils';

type Contact = { id:number; name:string; username:string; unread?:number };
type Message = { id:number; text:string; mine:boolean; time:string };
type Draft = { text:string; clientMessageId:string };
const errors: Record<string,string> = {
    setup:'尚未绑定，请导入 EdgeChat 配置', missing:'未找到配置文件，请先传到笔上',
    origin:'配置网址应为 https://chat.10171017.xyz', format:'密钥格式错误，请重新下载配置',
    storage:'保存失败，原配置已保留', network:'连接失败，请检查网络和时间',
    '401':'密钥失效，请重新导入', '403':'账号或私聊无权限', '404':'联系人或接口不存在',
    '429':'请求频繁，请稍后重试', '400':'发送失败，请检查消息长度与拉黑状态'
};
async function call(op:string, args:Record<string,unknown>={}) {
    const data = JSON.parse(await EdgeChat.call(op,JSON.stringify(args)));
    if (data.error) throw new Error(data.error);
    return data;
}

export default defineComponent({
    data() {
        return {
            $page: {} as FalconPage<Record<string,never>>,
            mode:'inbox', account:'', accountId:0, busy:false, visible:true, closed:false, timer:0,
            status:'', confirm:false, search:'', items:[] as Contact[], room:null as Contact|null,
            messages:[] as Message[], drafts:{} as Record<number,Draft>, draft:'', readId:0,
            history:false, pending:false, lastCheck:0
        };
    },
    computed: {
        title():string {
            if (this.mode==='config') return '聊天设置';
            if (this.mode==='contacts') return '联系人';
            if (this.mode==='chat') return this.room?.name || '私聊';
            return this.account ? '私聊 · '+this.account : 'EdgeChat';
        },
        shown():Contact[] {
            const q=this.search.trim().toLowerCase();
            return q ? this.items.filter(x=>(x.name+' '+x.username).toLowerCase().includes(q)) : this.items;
        }
    },
    mounted() {
        this.$page.$npage.setSupportBack(false);
        this.$page.$npage.on('backpressed',this.back);
        this.load('inbox');
        this.timer=setInterval(()=>{
            if (!this.visible || this.busy || this.history || Date.now()-this.lastCheck<10000) return;
            if (this.mode==='chat' || this.mode==='inbox') this.load(this.mode,true);
        },2000);
    },
    beforeDestroy() {
        this.closed=true;
        clearInterval(this.timer);
        this.$page.$npage.off('backpressed',this.back);
    },
    methods: {
        onShow(){ this.visible=true; },
        onHide(){ this.visible=false; },
        back() {
            if (this.pending) return;
            if (this.confirm) {this.confirm=false;return;}
            if (this.mode==='inbox' || (this.mode==='config' && (!this.accountId || this.status===errors['401']))) {
                this.closed=true;
                this.$page.finish();
                return;
            }
            if (!this.busy) {
                // Leave the conversation immediately, even when the network is unavailable.
                this.mode='inbox'; this.search=''; this.history=false; this.items=[];
                this.load('inbox');
            }
        },
        settings(){
            if (this.pending) return;
            this.mode='config';
            this.confirm=false;
            this.status='';
        },
        reset() {
            this.accountId=0; this.account=''; this.drafts={}; this.draft=''; this.search='';
            this.items=[]; this.room=null; this.messages=[]; this.readId=0; this.history=false;
        },
        fail(e:any) {
            const code=String(e?.message || '');
            this.status=errors[code] || errors.network;
            if (code==='401' || code==='setup') this.mode='config';
        },
        async configure(op:string) {
            if (this.busy) return;
            if (op==='clear' && !this.confirm) {this.confirm=true;return;}
            this.busy=this.pending=true;
            this.status=op==='clear'?'正在解绑…':'正在验证账号…';
            try {
                const data=await call(op);
                if (op==='clear' || this.accountId!==data.user?.userId) this.reset();
                this.confirm=false;
                if (op==='clear') {this.status='本机配置已删除';return;}
                this.setInbox(data);
                this.status=data.cleaned ? '已绑定，导入文件已清理' : '请手动删除明文配置文件';
            } catch (e) {this.fail(e);}
            finally {this.pending=this.busy=false;this.lastCheck=Date.now();}
        },
        setInbox(data:any) {
            if (data.user.userId!==this.accountId) this.reset();
            this.accountId=data.user.userId;
            this.account=data.user.displayName;
            this.history=false;
            this.mode='inbox';
            this.items=data.items;
        },
        async load(target:string, quiet=false) {
            if (this.busy || this.closed) return;
            this.busy=true;
            if (!quiet) this.status='加载中…';
            const current=this.mode;
            try {
                if (target==='chat') await this.fetchMessages(false);
                else {
                    const data=await call(target);
                    if (this.closed || current!==this.mode) return;
                    if (target!==current) this.search='';
                    if (target==='inbox') this.setInbox(data);
                    else {this.mode='contacts';this.items=data.items;}
                    this.history=false;
                }
                if (this.mode===target) this.status='';
            } catch (e) {if (this.mode===current) this.fail(e);}
            finally {this.busy=false;this.lastCheck=Date.now();}
        },
        async enter(item:Contact) {
            if (this.busy) return;
            this.pending=this.busy=true;
            this.status='打开私聊…';
            try {
                const id=this.mode==='contacts' ? (await call('open',{userId:item.id})).id : item.id;
                if (this.closed) return;
                this.room={...item,id};
                this.draft=this.drafts[id]?.text || '';
                this.messages=[]; this.readId=0;this.history=false;this.mode='chat';
                await this.fetchMessages(false);
                this.status='';
            } catch (e) {this.fail(e);}
            finally {this.pending=this.busy=false;this.lastCheck=Date.now();}
        },
        async fetchMessages(older:boolean) {
            const id=this.room!.id;
            const before=older ? this.messages[0]?.id : 0;
            const list:Message[]=(await call('messages',{id,before})).items;
            if (this.closed || this.mode!=='chat' || this.room?.id!==id) return;
            if (older && !list.length) {this.status='没有更早消息';return;}
            const latest=list[list.length-1]?.id || 0;
            const scroll=this.history || latest!==this.messages[this.messages.length-1]?.id;
            this.history=older;
            this.messages=list;
            if (scroll) {
                this.$nextTick(()=>setTimeout(()=>{
                    if (this.visible && !this.closed) (this.$refs.thread as any)?.scrollTo?.({x:0,y:999999,animated:false});
                },70));
            }
            if (!older && this.visible && latest>this.readId) {
                try {await call('read',{id,messageId:latest});this.readId=latest;} catch { /* Retry on refresh. */ }
            }
        },
        async earlier(){
            if (this.busy || !this.messages.length) return;
            this.busy=true;this.status='';
            try {await this.fetchMessages(true);} catch(e){this.fail(e);}
            finally {this.busy=false;}
        },
        edit() {
            if (this.pending) return;
            const id=this.room?.id;
            const chat=this.mode==='chat';
            openSoftKeyboard(()=>chat ? this.draft : this.search,value=>{
                if (!chat) {this.search=value;return;}
                if (!id || this.room?.id!==id || value===this.draft) return;
                this.draft=value;
                this.drafts[id]={text:value,clientMessageId:''};
            },undefined,true);
        },
        async send() {
            const id=this.room?.id;
            if (!id || this.busy || !this.draft.trim()) return;
            this.pending=this.busy=true;this.status='发送中…';
            const draft=this.drafts[id] || (this.drafts[id]={text:this.draft,clientMessageId:''});
            if (!draft.clientMessageId) draft.clientMessageId=Date.now().toString(36)+'_'+Math.random().toString(36).slice(2).padEnd(10,'0');
            try {
                await call('send',{id,content:draft.text,clientMessageId:draft.clientMessageId});
                delete this.drafts[id];this.draft='';this.status='';
                try {await this.fetchMessages(false);} catch {this.status='已发送，请刷新';}
            } catch(e) {this.fail(e);}
            finally {this.pending=this.busy=false;this.lastCheck=Date.now();}
        }
    }
});
