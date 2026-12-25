import fs from 'fs';
import { DEFAULT_PLAYER_APPID } from './AppSettings';

export async function openVideo(video, playerAppid) {
    if (playerAppid && playerAppid !== DEFAULT_PLAYER_APPID &&
        await fs.exists('/userdisk/miniapp/data/mini_app/pkg/' + playerAppid)) {
        const url = 'file://' + video.path;
        $falcon.navTo('falcon://' + playerAppid + '/index', {
            url, castUrl: url, title: video.name, from: 'math-book'
        });
        return;
    }
    $falcon.navTo('player', { path: video.path, title: video.name });
}
