const fs = require('fs');
const path = 'c:\\Users\\roger\\Downloads\\LoanTrackApp\\LoanTrackApp\\src\\components\\BorrowerDashboard.tsx';
let content = fs.readFileSync(path, 'utf8');

// Fix totalBorrowed -> filteredTotalBorrowed
content = content.replace(/\$\{totalBorrowed\.toLocaleString\(\)\}/g, '${filteredTotalBorrowed.toLocaleString()}');

// Fix syntax error: remove the specific string "           </>"
// We'll use a regex to find and remove the orphaned tag
content = content.replace(/\s+<\/>\s+\);\s+}/g, ' );\n    }');

fs.writeFileSync(path, content, 'utf8');
console.log('Fixed BorrowerDashboard.tsx');
