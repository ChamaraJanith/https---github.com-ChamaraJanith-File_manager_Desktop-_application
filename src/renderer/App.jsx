import React, { useState, useEffect, useRef } from 'react';
import { 
  Folder, FileText, Image, Music, Video, 
  Home, HardDrive, Settings, Search, ArrowLeft, 
  MoreVertical, Trash2, Edit2, Plus, Minus, Maximize, X,
  Copy, ClipboardPaste, Check, X as CancelIcon
} from 'lucide-react';
import './index.css';

const formatSize = (bytes) => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
};

function App() {
  const [currentPath, setCurrentPath] = useState('');
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  
  // Create State
  const [createModal, setCreateModal] = useState({ visible: false, type: 'folder' }); // type: 'folder' | 'file'
  const [newItemName, setNewItemName] = useState('');
  
  // Context Menu State
  const [contextMenu, setContextMenu] = useState({ visible: false, x: 0, y: 0, file: null });
  // Renaming State
  const [renamingFile, setRenamingFile] = useState(null);
  const [renameText, setRenameText] = useState('');
  // Clipboard State
  const [clipboard, setClipboard] = useState(null);

  const appRef = useRef(null);

  useEffect(() => {
    // Prevent default context menu
    const handleContext = (e) => e.preventDefault();
    document.addEventListener('contextmenu', handleContext);
    
    // Close context menu on click
    const handleClick = () => setContextMenu({ ...contextMenu, visible: false });
    document.addEventListener('click', handleClick);

    const init = async () => {
      if (window.electron) {
        try {
           const desktop = await window.electron.getDesktopPath();
           loadPath(desktop);
        } catch (e) { setError(e.message); }
      }
    };
    init();

    return () => {
        document.removeEventListener('contextmenu', handleContext);
        document.removeEventListener('click', handleClick);
    };
  }, []);

  const loadPath = async (path) => {
    setLoading(true);
    try {
      const items = await window.electron.readDir(path);
      setFiles(items);
      setCurrentPath(path);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleOpen = (item) => {
    if(renamingFile) return; 
    if (item.isDirectory) {
      loadPath(item.path);
    } else {
      window.electron.openPath(item.path);
    }
  };

  const handleBack = () => {
    const separator = currentPath.includes('\\') ? '\\' : '/';
    const parent = currentPath.substring(0, currentPath.lastIndexOf(separator));
    if (parent.length >= 2 || (parent.endsWith(':') && parent.length === 2)) {
         loadPath(parent.endsWith(':') ? parent + separator : parent);
    }
  };

  const openCreateModal = (type) => {
      setNewItemName(type === 'folder' ? 'New Folder' : 'New Text Document.txt');
      setCreateModal({ visible: true, type });
      setContextMenu({...contextMenu, visible: false});
  };

  const submitCreate = async () => {
    if (!newItemName.trim()) return;
    
    let res;
    if (createModal.type === 'folder') {
        res = await window.electron.createFolder(currentPath, newItemName);
    } else {
        res = await window.electron.createFile(currentPath, newItemName);
    }

    if(res.success) {
        loadPath(currentPath);
        setCreateModal({ visible: false, type: 'folder' });
    } else {
        alert(res.error);
    }
  };

  const handleDelete = async (path) => {
    if(confirm("Permanently delete this item?")) {
        await window.electron.deleteItem(path);
        loadPath(currentPath);
    }
    setContextMenu({...contextMenu, visible: false});
  };

  // --- RENAME LOGIC ---
  const startRename = (file) => {
    setRenamingFile(file.path);
    setRenameText(file.name);
    setContextMenu({...contextMenu, visible: false});
  };

  const submitRename = async () => {
    if(!renamingFile) return;
    await window.electron.renameItem(renamingFile, renameText);
    setRenamingFile(null);
    loadPath(currentPath);
  };

  // --- CLIPBOARD LOGIC ---
  const handleCopy = (path) => {
    setClipboard({ path, cut: false });
    setContextMenu({...contextMenu, visible: false});
  };

  const handlePaste = async () => {
    if(!clipboard) return;
    await window.electron.copyItem(clipboard.path, currentPath);
    loadPath(currentPath);
    setContextMenu({...contextMenu, visible: false});
  };

  const handleRightClick = (e, file) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
        visible: true,
        x: e.pageX,
        y: e.pageY,
        file: file 
    });
  };

  // Drag and Drop
  const handleDragStart = (e, file) => {
      e.dataTransfer.setData('text/plain', JSON.stringify({ path: file.path, name: file.name }));
      e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, targetFile) => {
      e.preventDefault();
      // Allow drop on folders or empty space (background)
      if (!targetFile || targetFile.isDirectory) {
          e.dataTransfer.dropEffect = e.dataTransfer.files.length > 0 ? 'copy' : 'move';
      }
  };

  const handleDrop = async (e, targetFolder = null) => {
      e.preventDefault();
      e.stopPropagation();
      
      const destPath = targetFolder ? targetFolder.path : currentPath;

      // 1. Handle External Files (OS -> App)
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          const files = Array.from(e.dataTransfer.files);
          for (const file of files) {
              // Electron File object has 'path' property
              await window.electron.copyItem(file.path, destPath);
          }
          loadPath(currentPath);
          return;
      }
      
      // 2. Handle Internal Drag (App -> App)
      const dataStr = e.dataTransfer.getData('text/plain');
      if (!dataStr) return;
      
      try {
          const source = JSON.parse(dataStr);
          if (source.path === destPath) return;

          const separator = destPath.includes('\\') ? '\\' : '/';
          const targetPath = destPath + separator + source.name;
          
          if (window.electron.moveItem) {
              await window.electron.moveItem(source.path, targetPath);
              loadPath(currentPath);
          }
      } catch (err) {
          console.error(err);
      }
  };

  const filteredFiles = files.filter(f => f.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="app-container" ref={appRef} onContextMenu={(e) => handleRightClick(e, null)}>
      
      {/* Create Modal */}
      {createModal.visible && (
          <div className="modal-overlay">
              <div className="modal-box">
                  <h3>Create {createModal.type === 'folder' ? 'Folder' : 'File'}</h3>
                  <input 
                    autoFocus
                    value={newItemName}
                    onFocus={e => createModal.type === 'folder' ? e.target.select() : null} // Auto select for folders, maybe files too?
                    onChange={(e) => setNewItemName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && submitCreate()}
                    placeholder="Name"
                  />
                  <div className="modal-actions">
                      <button onClick={() => setCreateModal({ ...createModal, visible: false })} className="btn-cancel">Cancel</button>
                      <button onClick={submitCreate} className="btn-create">Create</button>
                  </div>
              </div>
          </div>
      )}

      <div className="title-bar">
        <div className="app-name">NEXUS MANAGER</div>
        <div className="window-controls">
           <button onClick={() => window.electron?.windowControls('minimize')} className="win-btn min"><Minus size={10}/></button>
           <button onClick={() => window.electron?.windowControls('maximize')} className="win-btn max"><Maximize size={10}/></button>
           <button onClick={() => window.electron?.windowControls('close')} className="win-btn close"><X size={12}/></button>
        </div>
      </div>

      <div className="main-layout">
        <div className="sidebar">
           <div className="nav-item" onClick={async () => loadPath(await window.electron.getDesktopPath())}><Home size={18}/> Desktop</div>
           <div className="nav-item" onClick={() => loadPath('C:\\')}><HardDrive size={18}/> Local Disk (C:)</div>
           <div className="status-box">
              <div className="status-label">Total Items</div>
              <div className="status-value">{files.length}</div>
           </div>
        </div>

        <div className="content-area">
          <div className="header">
            <div className="h-left">
               <button onClick={handleBack} className="back-btn" disabled={!currentPath || currentPath.length < 4}><ArrowLeft size={20}/></button>
               <div className="path-bar">{currentPath}</div>
            </div>
            <div className="h-right">
               <input className="search-input" placeholder="Search..." value={search} onChange={e => setSearch(e.target.value)} />
               <button className="action-btn" onClick={() => openCreateModal('folder')}><Plus size={18}/> New Folder</button>
            </div>
          </div>

          <div className="file-grid"
             onDragOver={(e) => handleDragOver(e, null)}
             onDrop={(e) => handleDrop(e, null)}
          >
             {!loading && filteredFiles.map(file => (
               <div 
                 key={file.path} 
                 className={`file-card ${renamingFile === file.path ? 'renaming' : ''}`}
                 onClick={() => handleOpen(file)}
                 onContextMenu={(e) => handleRightClick(e, file)}
                 draggable={true}
                 onDragStart={(e) => handleDragStart(e, file)}
                 onDragOver={(e) => file.isDirectory ? handleDragOver(e, file) : null}
                 onDrop={(e) => file.isDirectory ? handleDrop(e, file) : null}
               >
                  <div className="icon-area">
                    {file.isDirectory ? <Folder size={32} className="folder-icon"/> : <FileText size={32} className="file-icon"/>}
                  </div>
                  
                  {renamingFile === file.path ? (
                      <div className="rename-box" onClick={e => e.stopPropagation()}>
                          <input 
                            autoFocus 
                            value={renameText} 
                            onFocus={e => e.target.select()}
                            onChange={e => setRenameText(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && submitRename()}
                          />
                          <button onClick={submitRename} className="confirm-btn"><Check size={12}/></button>
                          <button onClick={() => setRenamingFile(null)} className="cancel-btn"><CancelIcon size={12}/></button>
                      </div>
                  ) : (
                      <div className="name" title={file.name}>{file.name}</div>
                  )}
               </div>
             ))}
          </div>
        </div>
      </div>

      {/* Context Menu */}
      {contextMenu.visible && (
        <div className="context-menu" style={{ top: contextMenu.y, left: contextMenu.x }}>
           {contextMenu.file ? (
               <>
                  <div className="ctx-item" onClick={() => handleOpen(contextMenu.file)}>Open</div>
                  <div className="ctx-item" onClick={() => startRename(contextMenu.file)}>Rename</div>
                  <div className="ctx-item" onClick={() => handleCopy(contextMenu.file.path)}>Copy</div>
                  <div className="separator"></div>
                  <div className="ctx-item delete" onClick={() => handleDelete(contextMenu.file.path)}>Delete</div>
               </>
           ) : (
               <>
                  <div className="ctx-item" onClick={() => openCreateModal('folder')}>New Folder</div>
                  <div className="ctx-item" onClick={() => openCreateModal('file')}>New File</div>
                  {clipboard && <div className="ctx-item" onClick={handlePaste}>Paste</div>}
               </>
           )}
        </div>
      )}
    </div>
  );
}

export default App;
