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

import { defineComponent } from 'vue';
import { AI } from 'langningchen';
import { showError, showSuccess, showWarning } from '../../components/ToastMessage';
import { openSoftKeyboard } from '../../utils/softKeyboardUtils';

const catalog: Record<string, string[]> = {
    "deepseek": [
        "deepseek-flash",
        "deepseek-v4-pro"
    ],
    "openai": [
        "gpt-6-luna",
        "gpt-6.3-astra",
        "gpt-6.2-sol",
        "gpt-6.1-terra"
    ],
    "anthropic": [
        "claude-sonnet-5-6",
        "claude-opus-5-6",
        "claude-haiku-5-5",
        "claude-fable-5-2"
    ],
    "glm": [
        "glm-5.4",
        "glm-5.3-flash"
    ],
    "kimi": [
        "kimi-k3.1-pro",
        "kimi-k3.1-pro-highspeed"
    ],
    "gemini": [
        "gemini-helium",
        "gemini-4-neon",
        "gemini-4-hydrogen",
        "gemini-4-carbon"
    ],
    "grok": [
        "grok-4.7"
    ]
};

const presets = [
    { name: '综合学习', text: '你是词典笔上的学习助手。默认用简体中文，按用户要求切换语言。先给直接答案，再用短句解释关键依据。查词给出词性、常用释义和一条双语例句；翻译先给自然译文；解题说明关键步骤和易错点。遇到扫描错字或条件缺失，指出疑点并只追问必要信息。看不清或不确定时如实说明。适合横屏阅读，使用纯文本短段落，避免表格、Markdown 和表情。' },
    { name: '英语查词', text: '你是英语老师。单词按词性、核心释义、常用搭配、双语例句回答。句子先翻译，再点明关键语法。若有明显扫描错误，先给出最可能的原文并说明疑点。用简短纯文本，不用表格。' },
    { name: '理科解题', text: '你是理科辅导老师。先概括已知条件和所求，再分步写出公式、代入和结果，标明单位，最后给出一种验算或易错点。条件不全时先提问。使用纯文本公式，不用 LaTeX。' },
    { name: '简明回答', text: '先用一句话回答，再视需要补充最多三条关键依据。除非用户指定其他语言，使用简体中文。遇到不确定的信息请明确说明。使用纯文本，不用表格或表情。' }
];

type Mode = 'template' | 'keep' | 'replace' | 'clear' | 'import';
type Params = { baseUrl: string; modelName: string; systemPrompt: string; maxTokens: number; topP: number; temperature: number };

function valid(p: Params): boolean {
    return typeof p.baseUrl === 'string' && p.baseUrl.length <= 512 &&
        /^https:\/\/[a-zA-Z0-9.-]+(:[0-9]{1,5})?\/[a-zA-Z0-9._~/-]*$/.test(p.baseUrl) &&
        typeof p.modelName === 'string' && /^[^\s\x00-\x1f]{0,256}$/.test(p.modelName) &&
        typeof p.systemPrompt === 'string' && p.systemPrompt.length <= 4096 && !p.systemPrompt.includes('\0') &&
        Number.isInteger(p.maxTokens) && p.maxTokens > 0 && p.maxTokens <= 1048576 &&
        [p.temperature, p.topP].every(n => Number.isFinite(n) && n >= 0 && n <= 1);
}

export default defineComponent({
    data() {
        return {
            $page: {} as FalconPage<{}>,
            tab: 0, presets, profile: '', active: '', search: '', request: 0,
            profiles: [
                { id: 'deepseek', label: 'DeepSeek' },
                { id: 'openai', label: 'OpenAI' },
                { id: 'anthropic', label: 'Anthropic' },
                { id: 'glm', label: 'GLM' },
                { id: 'kimi', label: 'Kimi' },
                { id: 'gemini', label: 'Gemini' },
                { id: 'grok', label: 'Grok' },
                { id: 'siliconflow', label: '硅基特供' },
                { id: 'default', label: '自定义' },
            ],
            mode: 'keep' as Mode, manualKey: '',
            savedUrl: '', hasKey: false, unavailable: false, ready: false,
            params: { baseUrl: '', modelName: '', maxTokens: 1000, temperature: 0.7, topP: 1, systemPrompt: '' } as Params,
            source: '', online: false, modelNotice: '', busy: false, availableModels: [] as string[], balance: ''
        };
    },
    mounted() {
        try {
            AI.initialize();
            this.loadSettings();
            this.ready = true;
            if (this.hasKey) this.refresh(true);
        } catch { showError('无法加载配置，请检查存储空间和权限'); }
    },
    beforeDestroy() {
        this.manualKey = '';
        if (this.mode === 'import' || this.mode === 'template') AI.previewConfig('cancel');
    },
    computed: {
        filteredModels(): string[] {
            const list = this.online ? this.availableModels : (catalog[this.profile] || []);
            return list.filter(m => m.toLowerCase().includes(this.search.toLowerCase()));
        },
        keyStatus(): string {
            if (this.mode === 'template') return '模板待保存 · 不含 Key';
            if (this.mode === 'import') return this.source + ' · 待保存';
            if (this.mode === 'replace') return '新密钥待保存';
            if (this.mode === 'clear') return '保存后移除密钥';
            if (this.unavailable) return '解密失败，请重新导入';
            return this.hasKey ? '已加密保存' : '未设置';
        }
    },
    methods: {
        selectProfile(id: string) {
            if (id === this.profile) return;
            AI.previewConfig('cancel');
            this.loadSettings(id);
            if (this.hasKey && id === this.active) this.refresh(true);
        },
        searchModels() {
            openSoftKeyboard(() => this.search, value => { this.search = value.trim(); });
        },
        loadSettings(id = '') {
            this.request++;
            this.busy = false;
            this.search = '';
            const s = id ? AI.getSettings(id) : AI.getSettings();
            this.profile = s.profile;
            if (!id) this.active = s.profile;
            this.hasKey = s.hasApiKey;
            this.unavailable = s.keyUnavailable;
            this.savedUrl = s.baseUrl;
            this.params = {
                baseUrl: s.baseUrl, modelName: s.modelName, temperature: s.temperature,
                topP: s.topP, maxTokens: s.maxTokens, systemPrompt: s.systemPrompt
            };
            this.manualKey = '';
            this.mode = 'keep';
            this.balance = '';
            this.availableModels = [];
            this.online = false;
            this.modelNotice = '';
        },
        reset() {
            AI.previewConfig('cancel');
            this.loadSettings();
        },
        preview(source: 'computer' | 'file') {
            if (!this.ready) return;
            if (this.mode === 'import' || this.mode === 'template') this.reset();
            try {
                const draft = JSON.parse(AI.previewConfig(source));
                const { profile, withKey } = draft;
                delete draft.profile;
                delete draft.withKey;
                const saved = AI.getSettings(profile);
                const p: Params = { baseUrl: saved.baseUrl, modelName: saved.modelName,
                    maxTokens: saved.maxTokens, temperature: saved.temperature, topP: saved.topP, systemPrompt: saved.systemPrompt };
                for (const key of Object.keys(draft)) {
                    if (!Object.prototype.hasOwnProperty.call(p, key)) throw new Error();
                    Object.assign(p, { [key]: draft[key] });
                }
                if ((!draft.modelName && profile !== "default") || !valid(p)) throw new Error();
                this.loadSettings(profile);
                this.params = p;
                this.mode = withKey ? 'import' : 'template';
                this.source = source === 'computer' ? '电脑导入' : '文件导入';
                this.manualKey = '';
                this.tab = 0;
            } catch {
                AI.previewConfig('cancel');
                showError('导入失败，请检查文件位置、HTTPS 地址、模型和密钥格式');
            }
        },
        saveSettings() {
            if (!this.ready) return;
            const p = this.params;
            if ((!p.modelName && this.profile !== "default") || !valid(p)) return showWarning('请检查 HTTPS 地址、模型名、提示词或数值范围');
            if ((this.mode === 'keep' || this.mode === 'template') && (this.unavailable || (this.hasKey && p.baseUrl !== this.savedUrl)))
                return showWarning('更换地址或解密失败时，请重新导入密钥');
            try {
                const cleaned = AI.setSettings(this.manualKey, p.baseUrl, p.modelName, p.maxTokens,
                    p.temperature, p.topP, p.systemPrompt, this.mode, this.profile);
                this.loadSettings();
                $falcon.trigger('aiSettingsChanged', true);
                if (this.hasKey) {
                    if (!p.modelName) this.tab = 3;
                    this.refresh(true);
                }
                if (!cleaned) showWarning('配置已保存，源文件未删除，请手动检查');
                else showSuccess(this.hasKey ? '设置已保存，密钥已加密' : '设置已保存，当前无密钥');
            } catch { showError('未能保存，请检查地址、配置和设备存储'); }
        },
        editKey() {
            if (this.mode === 'import' || this.mode === 'template') return showWarning('请先撤销导入');
            openSoftKeyboard(() => '', value => {
                if (!value) return;
                this.manualKey = value;
                this.mode = 'replace';
            }, value => value && !/^[!-~]{1,4096}$/.test(value) ? '密钥格式无效' : undefined);
        },
        clearKey() {
            AI.previewConfig('cancel');
            this.manualKey = '';
            this.mode = 'clear';
        },
        edit(field: keyof Params) {
            if (field === 'modelName' && this.profile === 'siliconflow') return showWarning('硅基特供仅允许 deepseek-ai/DeepSeek-V3.2');
            if (field === 'baseUrl' && (this.profile !== 'default' || this.mode === 'import' || this.mode === 'template')) return showWarning('更换服务地址请用自定义模板');
            openSoftKeyboard(() => String(this.params[field]), value => {
                if (field === 'baseUrl') this.params.baseUrl = value.trim().replace(/\/?$/, '/');
                else if (field === 'modelName' || field === 'systemPrompt') this.params[field] = value.trim();
                else this.params[field] = Number(value);
            }, value => {
                if (field === 'systemPrompt') return value.length > 4096 ? '提示词最多 4096 字符' : undefined;
                if (field === 'modelName' && this.profile === 'default') return;
                if (!value.trim()) return '不能为空';
                if (field === 'baseUrl' || field === 'modelName') return;
                const n = Number(value);
                if (field === 'maxTokens') return Number.isInteger(n) && n > 0 && n <= 1048576 ? undefined : '请输入正整数';
                return n >= 0 && n <= 1 ? undefined : '请输入 0 到 1 之间的数值';
            });
        },
        async refresh(models: boolean) {
            if (models && this.profile === 'siliconflow') return;
            if (this.busy) return;
            if (!this.hasKey || this.mode !== 'keep' || this.profile !== this.active || this.params.baseUrl !== this.savedUrl)
                return showWarning('请先保存并启用模板和密钥');
            const request = ++this.request;
            this.busy = true;
            try {
                const data = models ? await AI.getModels() : await AI.getUserBalance();
                if (request !== this.request) return;
                if (Array.isArray(data)) {
                    this.availableModels = data;
                    this.online = data.length > 0;
                    this.modelNotice = this.online ? '' : '接口未返回模型';
                }
                else this.balance = data;
            } catch {
                if (request !== this.request) return;
                if (models) this.modelNotice = '刷新失败，保留原列表';
                else this.balance = '余额不可用';
            } finally {
                if (request === this.request) this.busy = false;
            }
        }
    }
});
