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

import { showWarning } from '../components/ToastMessage';

export function openSoftKeyboard(
    get: () => string,
    set: (value: string) => void,
    validate?: (value: string) => string | undefined,
    chinese = false
) {
    const currentValue = get();

    const handler = (e: { data: any }) => {
        $falcon.off('softKeyboard', handler);
        const result = e.data;
        if (result?.cancelled) return;
        const newValue = typeof result === 'string' ? result : result?.value ?? result?.text ?? result?.key;
        if (typeof newValue !== 'string') return;

        if (validate) {
            const validationError = validate(newValue);
            if (validationError) {
                showWarning(validationError);
                return;
            }
        }

        set(newValue);
    };

    $falcon.on('softKeyboard', handler);
    $falcon.navTo('softKeyboard', { data: currentValue, chinese });
}
