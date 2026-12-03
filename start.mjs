const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error(`Node.js 22.13 이상이 필요합니다. 현재 버전: ${process.version}`);
  process.exit(1);
}
try {
  const { tsImport } = await import('tsx/esm/api');
  await tsImport('./scripts/mcp-2026.ts', import.meta.url);
} catch (error) {
  if (error?.code !== 'ERR_MODULE_NOT_FOUND') throw error;
  console.error('필요한 패키지를 찾지 못했습니다. 이 폴더에서 npm ci를 실행한 뒤 다시 시작하세요.\n' + error.message);
  process.exit(1);
}
