// A page of the playground with an older copy of the sea's code in place of today's, to lay the two side by side or time them by turns (tools/sea/oldnew.mjs,
// tools/seaab.mjs --old=1). The copy stands beside the code while it is wanted and is taken away again: src/render/gpuocean0, src/wasm/sea0.
export async function older(page) {
  await page.route(/\/src\/(render\/gpuocean|wasm\/sea)\//, async (route) => {
    const url = route.request().url().replace('/src/render/gpuocean/', '/src/render/gpuocean0/').replace('/src/wasm/sea/', '/src/wasm/sea0/');
    const r = await route.fetch({ url }), type = r.headers()['content-type'] ?? '';
    // (the modules go by today's names among themselves, so that each is there once)
    if (/javascript/.test(type)) return route.fulfill({ response: r, body: (await r.text()).replaceAll('/src/render/gpuocean0/', '/src/render/gpuocean/').replaceAll('/src/wasm/sea0/', '/src/wasm/sea/') });
    return route.fulfill({ response: r });
  });
}
