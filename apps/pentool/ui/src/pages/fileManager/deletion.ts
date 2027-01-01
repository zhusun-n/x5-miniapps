import type { FileItem } from './fileManager';

export function quotePath(path: string): string {
  return "'" + path.replace(/'/g, "'\\''") + "'";
}

export function validTarget(parent: string, item: FileItem): boolean {
  const path = item.fullPath;
  return path.startsWith('/') && !/[\x00-\x1f\x7f]/.test(path)
    && path.slice(1).split('/').every(part => part && part !== '.' && part !== '..')
    && !item.name.includes('/') && item.name.trim() === item.name
    && path === (parent === '/' ? '' : parent) + '/' + item.name
    && /^\d+$/.test(item.inode) && item.type !== 'unknown';
}

export function isHighRiskDirectory(item: FileItem): boolean {
  // Only subdirectories of personal storage are ordinary recursive deletes.
  return item.type === 'directory' &&
    !/^\/userdisk\/(Favorite|Music|downloads|record)\/.+/.test(item.fullPath);
}

export function deleteCommand(parent: string, item: FileItem): string {
  if (!validTarget(parent, item)) throw new Error('目标路径不安全');
  const dir = quotePath(parent);
  const entry = quotePath('./' + item.name);
  const typeCheck = item.type === 'link' ? `[ -L ${entry} ]`
    : `[ ! -L ${entry} ] && [ ${item.type === 'directory' ? '-d' : '-f'} ${entry} ]`;
  // Anchor the operation in the checked physical directory. Never recurse for a file or link.
  // The native Shell bridge returns stdout even when the process exits with an error.
  return [
    `cd ${dir}`,
    `[ "$(pwd -P)" = ${dir} ]`,
    typeCheck,
    `[ "$(ls -id --color=never ${entry} | awk '{print $1}')" = '${item.inode}' ]`,
    `rm ${item.type === 'directory' ? '-r ' : ''}${entry}`,
    `[ ! -e ${entry} ] && [ ! -L ${entry} ]`,
    'echo DELETE_OK'
  ].join(' && ');
}
