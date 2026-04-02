const fs = require('fs');
const path = 'c:\\Users\\roger\\Downloads\\LoanTrackApp\\LoanTrackApp\\src\\components\\BorrowerDashboard.tsx';
let content = fs.readFileSync(path, 'utf8');

// Fix totalBorrowed -> filteredTotalBorrowed
content = content.replace(/\$\{totalBorrowed\.toLocaleString\(\)\}/g, '${filteredTotalBorrowed.toLocaleString()}');

// Fix syntax error at the end of the settings block
// Remove line 812 if it's precisely "           </>"
const lines = content.split('\n');
const fixedLines = lines.filter((line, index) => {
    // Current line index is 0-based, so line 812 is index 811
    if (index === 811 && line.trim() === '</>') {
        return false;
    }
    return true;
});

fs.writeFileSync(path, fixedLines.join('\n'), 'utf8');
console.log('Fixed BorrowerDashboard.tsx');
