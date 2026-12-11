import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import JSON5 from 'json5';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
import type { Config } from 'tailwindcss';
import ts from 'typescript';
import { build } from 'esbuild';
import { contentSecurityPolicy } from '../src/legacy/content-security.ts';
import { pageFiles, pageTemplateDirectory } from '../src/legacy/routes.ts';

const project = fileURLToPath(new URL('../', import.meta.url));
const publicDir = join(project, 'public');
const assetFolders = ['js', 'icons'] as const;
const staticFiles = [
    'logo.png', 'edathara-logo.png', 'Photos/munnar-sunrise.webp', 'manifest.json', 'service-worker.js',
    'family-tree-circular.css', 'family-archive.css', 'family-chat.css', 'family-dates.css', 'family-directory.css', 'family-tree-demo.css', 'member-profile-card.css', 'site-motion.css'
];
const cdnScript = /<script src="https:\/\/cdn\.tailwindcss\.com"><\/script>\r?\n?/;
const configScript = /<script>\s*tailwind\.config\s*=\s*([\s\S]*?)\s*<\/script>\r?\n?/;
const styleLayers = '@tailwind base;\n@tailwind components;\n@tailwind utilities;';

function withTailwind(document: string, sheet: string): { html: string; config: Partial<Config> } {
    const config = document.match(configScript)?.[1];
    const html = document.replace(cdnScript, '').replace(configScript, '')
        .replace('</head>', `    <link rel="stylesheet" href="/styles/${sheet}">\n</head>`);
    return { html, config: config ? JSON5.parse<Partial<Config>>(config) : {} };
}

const pages: Record<string, string> = {};
const photos = new Set<string>();
await mkdir(join(publicDir, 'styles'), { recursive: true });

const memberNavigation = await readFile(join(project, pageTemplateDirectory, 'member-navigation.html'), 'utf8');

const relationshipPanel = await readFile(join(project, pageTemplateDirectory, 'tree-relationship-panel.html'), 'utf8');

for (const file of pageFiles) {
    const source = (await readFile(join(project, pageTemplateDirectory, file), 'utf8'))
        .replace('<!-- Shared member navigation -->', () => memberNavigation.trim())
        .replace("<!-- Shared footer preferences -->", '<p class="site-design-credit">Designed with <span role="img" aria-label="love">&#9829;</span> for the Family by <a href="https://alvinthomas206.vercel.app/">alvinthomas206</a></p>')
        .replace('<!-- Shared tree relationship finder -->', () => relationshipPanel.trim())
        .replace('</head>', '    <link rel="stylesheet" href="/site-motion.css">\n    <script src="/js/site-theme.js"></script>\n</head>');
    for (const [photo] of source.matchAll(/Photos\/[A-Za-z0-9_.-]+\.(?:jpe?g|png|webp)(?=['"])/gi)) photos.add(photo);
    if (!cdnScript.test(source)) {
        pages[file] = source;
        continue;
    }
    const cssFile = `${basename(file, '.html')}.css`;
    const { html, config } = withTailwind(source, cssFile);
    const stylesheet = await postcss([tailwind({
        ...config,
        content: [
            { raw: source, extension: 'html' },
            join(project, 'js', '*.js').replaceAll('\\', '/'),
            join(project, 'src', 'browser', '*.ts').replaceAll('\\', '/')
        ]
    })]).process(styleLayers, { from: undefined });
    await writeFile(join(publicDir, 'styles', cssFile), stylesheet.css);
    pages[file] = html;
}

for (const folder of assetFolders) {
    const entries = await readdir(join(project, folder), { withFileTypes: true });
    for (const entry of entries) {
        if (entry.isFile()) staticFiles.push(`${folder}/${entry.name}`);
    }
}
for (const file of [...staticFiles, ...photos]) {
    const destination = join(publicDir, file);
    await mkdir(dirname(destination), { recursive: true });
    await copyFile(join(project, file), destination);
}

const browserDir = join(project, 'src', 'browser');
for (const file of await readdir(browserDir)) {
    if (!file.endsWith('.ts') || file.endsWith('.d.ts')) continue;
    const source = await readFile(join(browserDir, file), 'utf8');
    const browserSource = file === 'firebase-project.ts'
        ? source.replace('process.env.NEXT_PUBLIC_FIREBASE_API_KEY', () => JSON.stringify(process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? ''))
        : source;
    const { outputText } = ts.transpileModule(browserSource, {
        fileName: file,
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, rewriteRelativeImportExtensions: true }
    });
    await writeFile(join(publicDir, 'js', `${basename(file, '.ts')}.js`), outputText);
}

const generated = join(project, 'src', 'generated');
const firebaseSources = join(generated, 'firebase');
await mkdir(firebaseSources, { recursive: true });
const firebaseEntrypoints = Object.fromEntries(['app', 'auth', 'analytics', 'firestore', 'storage'].map((service) =>
    ['firebase-' + service, join(firebaseSources, service + '.mts')]));
await Promise.all(Object.entries(firebaseEntrypoints).map(([name, file]) =>
    writeFile(file, 'export * from "firebase/' + name.slice('firebase-'.length) + '";\n')));
await build({
    absWorkingDir: project,
    entryPoints: firebaseEntrypoints,
    outdir: join(publicDir, 'vendor', 'firebase'),
    bundle: true,
    splitting: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    legalComments: 'linked'
});
await build({
    absWorkingDir: project,
    stdin: {
        contents: [
            'export { hierarchy, tree } from "d3-hierarchy";',
            'export { linkRadial } from "d3-shape";',
            'export { select } from "d3-selection";',
            'export { zoom, zoomIdentity } from "d3-zoom";'
        ].join('\n'),
        resolveDir: project
    },
    outfile: join(publicDir, 'vendor', 'd3-tree.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    legalComments: 'linked'
});
await writeFile(join(generated, 'pages.ts'), `// Generated by prepare-site.mts.\nexport const legacyPages = ${JSON.stringify(pages)} as const;\nexport const pageSecurityPolicies = ${JSON.stringify(Object.fromEntries(Object.entries(pages).map(([file, html]) => [file, contentSecurityPolicy(html)])))} as const;\n`);
console.log(`Prepared ${pageFiles.length} Next.js pages and ${photos.size} linked photos.`);
