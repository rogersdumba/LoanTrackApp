const fs = require('fs');
const path = require('path');

const ownerPath = 'c:\\Users\\roger\\Downloads\\LoanTrackApp\\LoanTrackApp\\src\\components\\OwnerDashboard.tsx';
const borrowerPath = 'c:\\Users\\roger\\Downloads\\LoanTrackApp\\LoanTrackApp\\src\\components\\BorrowerDashboard.tsx';

function patchOwner() {
    let content = fs.readFileSync(ownerPath, 'utf8');
    const target = 'System Timezone';
    const insertionPoint = content.indexOf(target);
    if (insertionPoint === -1) {
        console.log('Target "System Timezone" not found in OwnerDashboard');
        return;
    }
    
    // Find the end of the surrounding div block
    const endBlockIndex = content.indexOf('</div>\n                 </div>', insertionPoint);
    if (endBlockIndex === -1) {
        console.log('End of block not found in OwnerDashboard');
        return;
    }
    
    const endOffset = endBlockIndex + '</div>\n                 </div>'.length;
    
    const newContent = `
                 <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-[2.5rem] p-10 text-white shadow-xl shadow-slate-200 relative overflow-hidden group mt-6">
                    <div className="relative z-10">
                      <h4 className="text-lg font-bold mb-2 flex items-center gap-3">
                         <div className="w-8 h-8 rounded-lg bg-white/10 text-white flex items-center justify-center backdrop-blur-md">
                            <Users className="w-4 h-4" />
                         </div>
                         Your Lender Code
                      </h4>
                      <p className="text-slate-300 text-xs mb-6 font-medium opacity-80">Share this unique code with your borrowers so they can connect to your dashboard and submit payments.</p>
                      
                      <div className="bg-white/5 backdrop-blur-md rounded-2xl p-6 border border-white/10 flex items-center justify-between">
                         <span className="text-3xl font-black tracking-[0.2em] font-mono">{user?.lender_code || '---'}</span>
                         <button 
                           onClick={() => {
                             if (user?.lender_code) {
                               navigator.clipboard.writeText(user.lender_code);
                               alert('Lender code copied to clipboard!');
                             }
                           }}
                           className="px-6 py-2 bg-emerald-500 text-white rounded-xl font-bold text-xs hover:bg-emerald-600 transition-all shadow-lg active:scale-95"
                         >
                            Copy Code
                         </button>
                      </div>
                    </div>
                    {/* Decorative pattern */}
                    <div className="absolute -bottom-12 -right-12 w-48 h-48 bg-emerald-500/10 rounded-full blur-3xl"></div>
                 </div>`;

    const updated = content.slice(0, endOffset) + '\\n' + newContent + content.slice(endOffset);
    fs.writeFileSync(ownerPath, updated);
    console.log('Patched OwnerDashboard');
}

function patchBorrower() {
    let content = fs.readFileSync(borrowerPath, 'utf8');
    const target = 'Active Status';
    const insertionPoint = content.indexOf(target);
    if (insertionPoint === -1) {
        console.log('Target "Active Status" not found in BorrowerDashboard');
        return;
    }
    
    const endBlockIndex = content.indexOf('</div>\n                 </div>', insertionPoint);
    if (endBlockIndex === -1) {
        console.log('End of block not found in BorrowerDashboard');
        return;
    }
    
    const endOffset = endBlockIndex + '</div>\n                 </div>'.length;
    
    const newContent = `
                 <div className="bg-white rounded-[2.5rem] p-10 border border-slate-100 shadow-soft mt-6">
                    <h4 className="text-lg font-bold text-slate-900 mb-8 flex items-center gap-3">
                       <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-500 flex items-center justify-center">
                          <Users className="w-4 h-4" />
                       </div>
                       Connect to Lender
                    </h4>
                    <p className="text-slate-400 text-xs mb-8 font-medium">Enter the unique code provided by your lender to connect your accounts and view your loans.</p>
                    <form onSubmit={handleConnectToLender} className="flex gap-4">
                       <input 
                         name="lender_code"
                         type="text" 
                         placeholder="LEND-XXXX"
                         className="flex-1 bg-slate-50 border-none rounded-xl py-3 px-4 font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500/20 uppercase font-mono tracking-widest text-center" 
                         required
                       />
                       <button 
                         type="submit"
                         className="px-8 py-3 bg-slate-900 text-white rounded-xl font-bold text-xs hover:bg-slate-800 transition-all shadow-lg active:scale-95"
                       >
                         Connect
                       </button>
                    </form>
                 </div>`;

    const updated = content.slice(0, endOffset) + '\\n' + newContent + content.slice(endOffset);
    fs.writeFileSync(borrowerPath, updated);
    console.log('Patched BorrowerDashboard');
}

patchOwner();
patchBorrower();
