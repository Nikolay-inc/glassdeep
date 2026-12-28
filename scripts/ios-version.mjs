// npm run ios:version — версия из package.json и номер сборки (число коммитов) в проект iOS. Нужно перед архивом в Xcode.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const build = execSync('git rev-list --count HEAD').toString().trim();
const file = 'ios/App/App.xcodeproj/project.pbxproj';
writeFileSync(file, readFileSync(file, 'utf8').replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`).replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${build};`));
console.log(`iOS: версия ${version}, сборка ${build}`);
