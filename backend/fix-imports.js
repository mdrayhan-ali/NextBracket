import fs from 'fs';
import path from 'path';

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat && stat.isDirectory()) {
      results = results.concat(walk(filePath));
    } else if (filePath.endsWith('.ts')) {
      results.push(filePath);
    }
  });
  return results;
}

const files = walk('./src');
let changed = 0;
for (const file of files) {
  let content = fs.readFileSync(file, 'utf8');
  let original = content;
  
  // Match relative imports that don't have .js at the end
  content = content.replace(/from\s+['"](\.[^'"]+?)(?<!\.js)['"]/g, (match, p1) => {
    return `from '${p1}.js'`;
  });
  
  if (content !== original) {
    fs.writeFileSync(file, content);
    changed++;
  }
}
console.log(`Fixed imports in ${changed} files.`);
