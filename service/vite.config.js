import { gzipSync } from "node:zlib";
import { readFileSync, writeFileSync, unlinkSync, copyFileSync, existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import {build as bundle} from 'esbuild';
import {localScenePlugin} from './tools/local-scene-plugin.mjs';
import {experiencePlugin} from './tools/experience-plugin.mjs';
import { staticHeaders,commonsPolicy } from './server/response-policy.js';
import { sites } from "@openai/sites-vite-plugin";

const hostingConfigured = existsSync(resolve(process.cwd(), ".openai", "hosting.json"));

// Compress the editor's ?raw import during the production build. The validation grid stays
// in the worker, never in a public asset or a browser download.
const rawGrid = {
  name: "raw-editor-grid",
  setup(build) {
    build.onLoad({ filter: /validation\.json$/ }, ({ path, suffix }) => {
      if (suffix === "?raw") return { contents: "gzip:" + gzipSync(readFileSync(path)).toString("base64"), loader: "text" };
    });
  },
};

function sitesStaticWorker() {
  return {
    name: "sites-static-worker",
    transformIndexHtml(html,ctx){
      if(ctx.path!=='/commons/index.html')return html;
      return html.replace('<meta charset="UTF-8">', '<meta charset="UTF-8">\n <meta name="referrer" content="strict-origin-when-cross-origin">\n <meta http-equiv="Content-Security-Policy" content="'+commonsPolicy+'">');
    },
    async closeBundle() {
      writeFileSync(resolve('dist/client/_headers'),staticHeaders());
      const output = resolve(process.cwd(), "dist", "server", "index.js");
      mkdirSync(resolve(output, ".."), { recursive: true });
      // The hosted asset router serves matching files before Worker.fetch,
      // so deliver this one HTML document through the Worker. Leave the
      // hashed JS, CSS, models and images on the static path. Keep the file
      // for ordinary local Vite preview outside a Sites checkout.
      const entry = resolve('dist/client/commons/index.html');
      const html = readFileSync(entry,'utf8');
      if (!html.includes(commonsPolicy)) throw new Error('Missing Commons document policy');
      await bundle({entryPoints:['server/index.js'],outfile:output,bundle:true,format:'esm',platform:'browser',target:'es2022',
        define:{__COMMONS_DOCUMENT__:JSON.stringify(html)},plugins:[rawGrid],minify:true});
      if (hostingConfigured) unlinkSync(entry);
    },
  };
}

export default defineConfig({
  plugins: [...(hostingConfigured ? [sites()] : []),localScenePlugin(resolve('..')),experiencePlugin(),sitesStaticWorker()],
  publicDir: "public",
  build: {
    outDir: "dist/client",
    emptyOutDir: true,
    target: "es2022",
    rollupOptions: {
      input: {
        home: resolve(process.cwd(), "index.html"),
        seoul: resolve(process.cwd(), "seoul", "index.html"),
        commons: resolve(process.cwd(), "commons", "index.html"),
        catalog: resolve(process.cwd(), "catalog", "index.html"),
        routes: resolve(process.cwd(), "routes", "index.html"),
        station: resolve(process.cwd(), "app", "index.html"),
      },
    },
  },
});
