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

export type aboutOptions = {};

const about = defineComponent({
    data() {
        return {
            $page: {} as FalconPage<aboutOptions>,
            version: $falcon.$app.$meta.version
        };
    },
    mounted() {
        // 设置返回键支持
        this.$page.$npage.setSupportBack(true);
        this.$page.$npage.on("backpressed", this.handleBackPress);
    },
    
    beforeDestroy() {
        this.$page.$npage.off("backpressed", this.handleBackPress);
    },
    
    methods: {
        // 处理返回键
        handleBackPress() {
            this.$page.finish();
        },
        
        goToUpdate() {
            $falcon.navTo("update", {});
        }
    }
});

export default about;
