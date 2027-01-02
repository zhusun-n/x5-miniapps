// Build with .NET Framework csc /target:winexe /codepage:65001 /r:System.Web.Extensions.dll
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Forms;

internal sealed class PenToolSetup : Form {
    readonly TextBox endpoint = new TextBox(), secret = new TextBox(), prompt = new TextBox();
    readonly Label status = new Label();
    readonly Button send = new Button(), export = new Button();
    readonly ComboBox model = new ComboBox();
    readonly ComboBox profile = new ComboBox();
    sealed class Provider {
        public readonly string Id, Label, Url;
        public readonly string[] Models;
        public string Model { get { return Models[0]; } }
        public Provider(string id, string label, string url, params string[] models) {
            Id = id; Label = label; Url = url; Models = models;
        }
        public override string ToString() { return Label; }
    }
    Provider Selected { get { return (Provider)profile.SelectedItem; } }
    string adb;

    [STAThread]
    static void Main() {
        Application.EnableVisualStyles();
        Application.Run(new PenToolSetup());
    }

    internal static string FindAdb() {
        var dirs = new List<string>();
        dirs.Add(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Android\Sdk\platform-tools"));
        dirs.Add(@"D:\App\adb");
        dirs.AddRange((Environment.GetEnvironmentVariable("PATH") ?? "").Split(';'));
        foreach (var dir in dirs) {
            if (String.IsNullOrWhiteSpace(dir) || !Path.IsPathRooted(dir)) continue;
            var exe = Path.Combine(dir, "adb.exe");
            if (File.Exists(exe)) return exe;
        }
        return null;
    }

    static string Run(string exe, string args) {
        var info = new ProcessStartInfo(exe, args) {
            CreateNoWindow = true, UseShellExecute = false,
            RedirectStandardError = true, RedirectStandardOutput = true
        };
        using (var p = Process.Start(info)) {
            p.BeginErrorReadLine();
            if (!p.WaitForExit(15000)) { p.Kill(); throw new Exception("ADB 超时，请检查 USB 连接。"); }
            var output = p.StandardOutput.ReadToEnd();
            if (p.ExitCode != 0) throw new Exception("ADB 操作失败，请检查连接和设备授权。");
            return output;
        }
    }

    internal static void Transfer(string exe, byte[] data, bool chat = false) {
        string id = Guid.NewGuid().ToString("N");
        string local = Path.Combine(Path.GetTempPath(), "pentool-" + id + ".json");
        string prefix = chat ? "-d " : "";
        string dir = chat ? "/tmp/pentool-edgechat-upload" : "/tmp/pentool-ai-upload";
        string target = chat ? "/tmp/pentool-edgechat.json" : "/tmp/pentool-ai.json";
        const string err = "请只连接一支已授权的词典笔，并确认 ADB 已鉴权。";
        if (Run(exe, prefix + "get-state").Trim() != "device" ||
            !Run(exe, prefix + "shell id").Contains("uid=0")) throw new Exception(err);
        if (!Run(exe, prefix + "shell \"test ! -e " + target + " && mkdir -m 700 " + dir + " && echo OK\"").Contains("OK")) throw new Exception("请先在笔上导入待处理的配置，或重启词典笔后重试。");
        try {
            using (var f = new FileStream(local, FileMode.CreateNew, FileAccess.Write, FileShare.None)) {
                f.Write(data, 0, data.Length);
            }
            Run(exe, prefix + "push \"" + local + "\" " + dir + "/config");
            string cmd = "cd " + dir + " && chmod 600 config && test ! -e " + target +
                " && mv -n config " + target + " && test ! -e config && echo SENT";
            if (!Run(exe, prefix + "shell \"" + cmd + "\"").Contains("SENT"))
                throw new Exception("发送未完成。如果笔上已有待导入配置，请先导入或重启词典笔。");
        } finally {
            try { File.Delete(local); }
            finally { Run(exe, prefix + "shell rm -f " + dir + "/config"); Run(exe, prefix + "shell rmdir " + dir); }
        }
    }

    internal static byte[] ChatConfig(string file) {
        if (new FileInfo(file).Length > 4096) throw new Exception("文件过大，请选择网页导出的聊天配置。");
        var json = new JavaScriptSerializer();
        Dictionary<string, string> config;
        try { config = json.Deserialize<Dictionary<string,string>>(File.ReadAllText(file, Encoding.UTF8)); }
        catch { throw new Exception("配置格式错误，请选择网页导出的 JSON 文件。"); }
        const string origin = "https://chat.10171017.xyz";
        string host, key;
        if (config == null || !config.TryGetValue("baseUrl",out host) || host != origin ||
            !config.TryGetValue("apiKey",out key) || key == null || !System.Text.RegularExpressions.Regex.IsMatch(key, @"\Aec_[0-9a-f]{64}\z"))
            throw new Exception("请选择 chat.10171017.xyz 导出的设备密钥配置。");
        return Encoding.UTF8.GetBytes(json.Serialize(new { baseUrl = host, apiKey = key }));
    }
    void SendChat() {
        try {
            using (var d = new OpenFileDialog {Title="选择 EdgeChat 下载的配置文件",Filter="EdgeChat 配置|*.json"}) {
                if (d.ShowDialog() != DialogResult.OK) return;
                byte[] config = ChatConfig(d.FileName);
                if (adb == null) adb = FindAdb();
                if (adb == null) {
                    using (var a = new OpenFileDialog {Title="选择 adb.exe",Filter="ADB|adb.exe"}) {
                        if (a.ShowDialog() != DialogResult.OK) return;
                        adb = a.FileName;
                    }
                }
                Transfer(adb, config, true);
                status.Text = "配置已通过 USB 传输，请在词典笔「聊天 → 配置」点「电脑导入」。";
            }
        } catch(Exception e) { status.Text = e.Message; }
    }

    void Caption(string title, int x, int y, int width) {
        var l = new Label { Text = title, ForeColor = Color.FromArgb(42,61,82) };
        l.SetBounds(x,y,width,28);
        Controls.Add(l);
    }
    void Field(Control field, string title, int y) {
        Caption(title,24,y+4,108);
        field.SetBounds(136,y,490,30);
        Controls.Add(field);
    }
    public PenToolSetup() {
        Text = "PenTool 配置助手";
        Font = new Font("Microsoft YaHei UI",10F);
        BackColor = Color.White;
        ClientSize = new Size(650,538);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        AutoScaleMode = AutoScaleMode.Dpi;
        Caption("API 模板",24,19,108);
        profile.DropDownStyle = ComboBoxStyle.DropDownList;
        profile.SetBounds(136,16,490,30);
        profile.Items.AddRange(new object[] {
            new Provider("deepseek", "DeepSeek 官方", "https://api.deepseek.com/", "deepseek-flash", "deepseek-v4-pro"),
            new Provider("openai", "OpenAI 官方", "https://api.openai.com/v1/", "gpt-6-luna", "gpt-6.3-astra", "gpt-6.2-sol", "gpt-6.1-terra"),
            new Provider("anthropic", "Anthropic · Claude", "https://api.anthropic.com/v1/", "claude-sonnet-5-6", "claude-opus-5-6", "claude-haiku-5-5", "claude-fable-5-2"),
            new Provider("glm", "智谱 GLM · 国内通用 API", "https://open.bigmodel.cn/api/paas/v4/", "glm-5.4", "glm-5.3-flash"),
            new Provider("kimi", "月之暗面 Kimi · 国内", "https://api.moonshot.cn/v1/", "kimi-k3.1-pro", "kimi-k3.1-pro-highspeed"),
            new Provider("gemini", "Google Gemini", "https://generativelanguage.googleapis.com/v1beta/openai/", "gemini-helium", "gemini-4-neon", "gemini-4-hydrogen", "gemini-4-carbon"),
            new Provider("grok", "xAI · Grok", "https://api.x.ai/v1/", "grok-4.7"),
            new Provider("siliconflow", "硅基流动 SiliconFlow 特供 · 仅 DeepSeek-V3.2", "https://api.siliconflow.cn/v1/", "deepseek-ai/DeepSeek-V3.2"),
            new Provider("default", "自定义 · OpenAI 兼容", "", ""),
        });
        profile.SelectedIndexChanged += (o,e) => {
            secret.Clear();
            endpoint.ReadOnly = Selected.Id != "default";
            endpoint.Text = Selected.Url;
            model.Items.Clear();
            model.DropDownStyle = Selected.Id == "siliconflow" ? ComboBoxStyle.DropDownList : ComboBoxStyle.DropDown;
            model.Items.AddRange(Selected.Models);
            model.SelectedIndex = 0;
            model.Enabled = Selected.Id != "siliconflow";
        };
        Controls.Add(profile);
        Caption("自定义模板可先留空模型，导入后在笔上获取列表。仅使用可信 HTTPS 地址。",24,53,600);
        Field(endpoint,"服务地址",92);

        Field(model,"模型名称",133);
        profile.SelectedIndex = 0;
        Field(secret,"API Key",174);
        secret.UseSystemPasswordChar = true;
        secret.MaxLength = 4096;
        Field(prompt,"提示词（可选）",215);
        prompt.Multiline = true;
        prompt.Height = 83;
        prompt.MaxLength = 4096;
        prompt.ScrollBars = ScrollBars.Vertical;
        Caption("Key 留空只发送模板，沿用同模板同地址的密钥。切换模板会清空输入的 Key。",24,309,609);
        send.Text = "通过 USB 发送";
        send.SetBounds(24,350,288,42);
        send.BackColor = Color.FromArgb(21,96,154);
        send.ForeColor = Color.White;
        send.FlatStyle = FlatStyle.Flat;
        export.Text = "另存为明文 JSON…";
        export.SetBounds(326,350,300,42);
        send.Click += (o,e) => Submit(true);
        export.Click += (o,e) => Submit(false);
        status.SetBounds(24,402,605,70);
        status.ForeColor = Color.FromArgb(21,96,115);
        status.Text = "发送后，在词典笔的 AI 助手中点「设」→「从电脑导入」→「确认导入」。";
        var chat = new Button { Text = "选择 EdgeChat 配置文件并通过 USB 发送（独立于 AI 设置）" };
        chat.SetBounds(24,472,602,44);
        chat.Click += (o,e) => SendChat();
        Controls.AddRange(new Control[]{send,export,status,chat});
    }

    void Submit(bool usb) {
        try {
            if (Selected.Id == "siliconflow" && (endpoint.Text != Selected.Url || model.Text != Selected.Model))
                throw new Exception("硅基流动特供仅允许 deepseek-ai/DeepSeek-V3.2。");
            string url = endpoint.Text.Trim().TrimEnd('/') + "/";
            if (!System.Text.RegularExpressions.Regex.IsMatch(url, @"^https://[a-zA-Z0-9.-]+(:[0-9]{1,5})?/[a-zA-Z0-9._~/-]*$") ||
                url.EndsWith("/chat/completions/") || url.Length > 512) throw new Exception("请填写 HTTPS 基础地址，不含 chat/completions。");
            if (!System.Text.RegularExpressions.Regex.IsMatch(model.Text.Trim(), @"^\S{0,256}$") ||
                !System.Text.RegularExpressions.Regex.IsMatch(secret.Text.Trim(), @"^[!-~]{0,4096}$"))
                throw new Exception("请检查模型名称或密钥格式。");
            if (Selected.Id != "default" && model.Text.Trim().Length == 0) throw new Exception("请填写模型名称。");
            var config = new Dictionary<string,object> {
                {"baseUrl",url}, {"modelName",model.Text.Trim()}, {"profile",Selected.Id}
            };
            if (!String.IsNullOrWhiteSpace(secret.Text)) config.Add("apiKey", secret.Text.Trim());
            if (!String.IsNullOrWhiteSpace(prompt.Text)) config.Add("systemPrompt",prompt.Text.Trim());
            byte[] data = Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(config));
            if (data.Length > 32768) throw new Exception("配置超过 32 KB，请缩短提示词。");
            try {
                if (usb) {
                    if (adb == null) adb = FindAdb();
                    if (adb == null) {
                        using(var d = new OpenFileDialog {Title="请选择 Android Platform Tools 中的 adb.exe",Filter="ADB|adb.exe"}) {
                            if (d.ShowDialog() != DialogResult.OK) return;
                            adb = d.FileName;
                        }
                    }
                    status.Text = "正在通过 USB 发送…";
                    status.Refresh();
                    Transfer(adb,data);
                    status.Text = "已发送。请在笔上点「从电脑导入」，核对地址和模型后点「确认导入」。";
                } else {
                    using(var d = new SaveFileDialog {Filter="JSON|*.json",FileName="pentool-ai.json",Title="此文件含明文密钥，导入后请删除电脑上的副本"}) {
                        if (d.ShowDialog() != DialogResult.OK) return;
                        File.WriteAllBytes(d.FileName,data);
                        status.Text = "请将 pentool-ai.json 复制到笔的 Favorite 目录，点「从文件导入」。用完请删除电脑上的明文副本。";
                    }
                }
                secret.Clear();
            } finally { Array.Clear(data,0,data.Length); }
        } catch (Exception ex) { status.Text = ex.Message; }
    }
}
