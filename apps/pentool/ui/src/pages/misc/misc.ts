import { defineComponent } from 'vue';
import { Shell } from 'langningchen';

export default defineComponent({
    data() {
        return {
            $page: {} as FalconPage<Record<string, never>>,
            busy: false, ready: false, message: '',
            brightness: -1, timeout: -1,
            levels: [10, 20, 30, 45, 60, 80, 100],
            times: [30, 60, 300, 600, 1800, 3600, 7200, 10800, 2147483647]
        };
    },
    mounted() {
        this.$page.$npage.setSupportBack(true);
        this.$page.$npage.on('backpressed', this.handleBack);
        this.refresh();
    },
    beforeDestroy() {
        this.$page.$npage.off('backpressed', this.handleBack);
    },
    methods: {
        handleBack() { this.$page.finish(); },
        duration(seconds: number) {
            if (seconds < 0) return '—';
            if (seconds === 2147483647) return '常亮';
            if (seconds >= 3600 && seconds % 3600 === 0) return seconds / 3600 + '小时';
            if (seconds >= 60 && seconds % 60 === 0) return seconds / 60 + '分';
            return seconds + '秒';
        },
        async refresh(kind?: 'level' | 'time', value?: number) {
            if (this.busy) return;
            this.busy = true;
            this.message = '正在读取…';
            try {
                if (!this.ready) {
                    await Shell.initialize();
                    this.ready = true;
                }
                if (kind === 'level' && value !== undefined && this.levels.includes(value)) {
                    await Shell.exec('hal-screen set ' + value);
                } else if (kind === 'time' && value !== undefined && this.times.includes(value)) {
                    await Shell.exec('hal-screen bright_time ' + value);
                }
                const level = /get_brightness:\s*(\d+)/.exec(await Shell.exec('hal-screen get'));
                const time = /bright_time:\s*(\d+)/.exec(await Shell.exec('hal-screen bright_time'));
                this.brightness = level ? Number(level[1]) : -1;
                this.timeout = time ? Number(time[1]) : -1;
                this.message = !level || !time ? '部分设置无法读取' :
                    this.timeout === 2147483647 ? '常亮会增加耗电' : '';
            } catch {
                this.message = '操作失败，请刷新';
            } finally {
                this.busy = false;
            }
        }
    }
});
