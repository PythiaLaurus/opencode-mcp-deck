// @bun
// src/entities/navigator-release/model/changelog.ts
async function readBundledChangelog2() {
  const packaged = Bun.file(new URL("../CHANGELOG.md", import.meta.url));
  if (await packaged.exists())
    return packaged.text();
  return Bun.file(new URL("../../../../CHANGELOG.md", import.meta.url)).text();
}
export { readBundledChangelog2 };
