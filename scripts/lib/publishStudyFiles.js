// Vite plugin: publishes config.json and messages.json beside index.html, in
// `vite build` (written into dist/) and in `vite dev` (served at the root), so
// the ELiDDI backend can fetch them from the study's site (ADR 0010). The files
// are made by studyFiles() from the same config the page embeds (readConfig.js).
//
// By the time the bundle is generated the page has been built, which already
// stopped the build if the config didn't match config/config.schema.json, so
// nothing here validates again.
import { readConfigJson } from './readConfig.js';
import { STUDY_FILES, studyFiles } from './studyFiles.js';

export function publishStudyFiles({ read = readConfigJson } = {}) {
  return {
    name: 'publish-study-files',

    generateBundle() {
      const files = studyFiles(read().json);
      for (const fileName of STUDY_FILES) {
        this.emitFile({ type: 'asset', fileName, source: files[fileName] });
      }
    },

    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const fileName = (req.url ?? '').split('?')[0].replace(/^\//, '');
        if (!STUDY_FILES.includes(fileName)) {
          return next();
        }
        // read per request, so an edit to config/config.json shows on reload
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(studyFiles(read().json)[fileName]);
      });
    },
  };
}
