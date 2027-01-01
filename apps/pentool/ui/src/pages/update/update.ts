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
import { Shell } from 'langningchen';

const api = 'https://api.github.com/repos/zhusun-n/x5-miniapps/releases';
const appId = '8001749644971193';
const root = '/userdisk/miniapp/data/mini_app/pkg/' + appId;
// Only use the CA file installed with this app. The X5 system CA directory is empty.
const curl = 'for ca in ' + root + '/[ab]/assets/github-ca.pem; do [ -s "$ca" ] && break; done; ' +
    'curl -q -fsSL --proto "=https" --proto-redir "=https" --cacert "$ca" --connect-timeout 12 --retry 1 ';

type Package = { version: string; id: number; size: number; hash: string };
function selectPackage(release: any): Package {
    if (release.draft || release.prerelease || !Array.isArray(release.assets)) throw Error();
    // The release tag describes the whole suite. The AMR filename carries the app version.
    const pattern = /^(?:PenTool|pentool-x5pro)-(\d{1,6}\.\d{1,6}\.\d{1,6})\.amr$/i;
    const matches = release.assets.filter((a:any) => a.state === 'uploaded' && pattern.test(a.name));
    if (matches.length !== 1) throw Error();
    const a = matches[0];
    if (!Number.isSafeInteger(a.id) || a.id <= 0 || !Number.isSafeInteger(a.size) ||
        a.size <= 0 || a.size > 32*1024*1024 || !/^sha256:[a-f0-9]{64}$/.test(a.digest)) throw Error();
    return {version: pattern.exec(a.name)![1], id:a.id, size:a.size, hash:a.digest.slice(7)};
}
function newer(a:string, b:string) {
    const left = a.split('.').map(Number), right = b.split('.').map(Number);
    for (let i=0; i<3; ++i) if (left[i] !== right[i]) return left[i] > right[i];
    return false;
}

export default defineComponent({
    data() {
        return {
            $page: {} as FalconPage<Record<string, never>>,
            current: $falcon.$app.$meta.version,
            pkg: null as Package | null,
            phase: 'idle', message: '', closed: false, cancelled: false,
        };
    },
    mounted() {
        this.$page.$npage.setSupportBack(false);
        this.$page.$npage.on('backpressed',this.back);
        this.check();
    },
    beforeDestroy() {
        this.closed = true;
        this.$page.$npage.off('backpressed',this.back);
    },
    computed: {
        busy(): boolean { return ['checking','downloading','installing'].includes(this.phase); },
        available(): boolean { return !!this.pkg && newer(this.pkg.version,this.current); },
        latest(): string {
            return this.pkg ? this.pkg.version + '   ·   ' + (this.pkg.size/1048576).toFixed(2) + ' MB' : '—';
        }
    },
    methods: {
        onShow() { this.closed = false; },
        onHide() {
            this.closed = true;
            if (this.phase === 'downloading') this.cancelled = true;
        },
        back() {
            if (this.phase === 'done') return $falcon.$app.finish();
            if (this.phase === 'installing') return;
            this.closed = true;
            this.$page.finish();
        },
        async check() {
            if (this.busy || this.phase === 'done' || this.closed) return;
            this.phase = 'checking';
            this.message = '正在查询 GitHub 最新正式版…';
            this.pkg = null;
            try {
                await Shell.initialize();
                const raw = await Shell.exec(curl + '--max-time 22 --max-filesize 1048576 ' + api + '/latest');
                if (this.closed) return;
                if (!raw.trim()) throw Error();
                const release = JSON.parse(raw);
                try { this.pkg = selectPackage(release); }
                catch { this.message = '发布页缺少可验证的 PenTool 安装包'; return; }
                this.message = this.available ? '发现新版本，安装前请保存工作。' :
                    this.current === this.pkg!.version ? '已是最新版本' : '当前版本高于发布版';
            } catch {
                if (!this.closed)
                    this.message = '检查失败，请检查网络、设备时间或稍后重试。';
            } finally { this.phase = 'idle'; }
        },
        async install() {
            const pkg = this.pkg;
            if (!pkg || !this.available || this.phase === 'done' || this.busy || this.closed) return;
            let dir = '';
            let received = false;
            this.cancelled = false;
            this.phase = 'downloading';
            this.message = '正在从 GitHub 下载并校验，请保持联网…';
            try {
                const tmp = (await Shell.exec('mktemp -d /tmp/ptupd.XXXXXX')).trim();
                if (!/^\/tmp\/ptupd\.[A-Za-z0-9]{6}$/.test(tmp)) throw Error();
                dir = tmp;
                const file = dir + '/PenTool.amr';
                const result = await Shell.exec(curl + '--max-time 180 --max-filesize ' + pkg.size +
                    ' -H "Accept: application/octet-stream" -o ' + file + ' ' + api + '/assets/' + pkg.id +
                    ' && wc -c < ' + file + ' && sha256sum ' + file);
                if (this.closed || this.cancelled) return;
                const [size,hash] = result.trim().split(/\s+/);
                if (!size) throw Error();
                received = true;
                if (Number(size) !== pkg.size || hash !== pkg.hash) throw Error();
                const manifest = JSON.parse(await Shell.exec('unzip -p ' + file + ' manifest.json'));
                if (String(manifest.appid) !== appId || manifest.version !== pkg.version ||
                    manifest.appName !== 'PenTool' || !manifest.cert?.['libs/libjsapi_langningchen.so']) throw Error();
                if (this.closed || this.cancelled) return;
                this.phase = 'installing';
                this.message = '校验通过，正在安装，请勿关机…';
                const output = await Shell.exec('miniapp_cli install ' + file);
                const status = JSON.parse(output.slice(output.indexOf('{'),output.lastIndexOf('}')+1));
                if (status.ret !== 0 || String(status.appid) !== appId) throw Error();
                this.phase = 'done';
                this.message = '安装成功，请退出并重新打开 PenTool。';
            } catch {
                if (this.phase === 'installing') this.message = '安装未确认，请重开应用核对版本。';
                else this.message = received ? '安装包校验失败，已阻止安装。' : '下载失败，请检查网络和可用空间后重试。';
                this.phase = 'idle';
            } finally {
                if (this.cancelled && this.phase === 'downloading') {
                    this.phase = 'idle';
                    this.message = '已取消安装';
                }
                if (dir) {
                    try { await Shell.exec('rm -f ' + dir + '/PenTool.amr; rmdir ' + dir); } catch { /* tmpfs */ }
                }
            }
        }
    }
});
