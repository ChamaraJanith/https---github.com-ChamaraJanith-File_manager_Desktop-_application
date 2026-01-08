const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const fsPromises = require('fs').promises;

function createWindow() {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    frame: false, // Custom Title Bar
    transparent: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false, // Disable sandbox for local file system access reliability
      webSecurity: false // Allow loading local resources
    },
    backgroundColor: '#00000000',
  });

  // Load the index.html of the app.
  if (!app.isPackaged) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools(); // Open DevTools in dev mode
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  // Window Control Handlers
  ipcMain.on('window-controls', (event, action) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return;
    switch (action) {
      case 'minimize': win.minimize(); break;
      case 'maximize': win.isMaximized() ? win.unmaximize() : win.maximize(); break;
      case 'close': win.close(); break;
    }
  });

  // --- FILE SYSTEM HANDLERS ---

  ipcMain.handle('get-desktop-path', () => {
    return app.getPath('desktop');
  });

  ipcMain.handle('read-dir', async (event, dirPath) => {
    try {
      if (!dirPath) throw new Error("Path is required");
      
      const dirents = await fsPromises.readdir(dirPath, { withFileTypes: true });
      
      // Map to simple objects
      const items = await Promise.all(dirents.map(async (dirent) => {
        try {
          const fullPath = path.join(dirPath, dirent.name);
          const stats = await fsPromises.stat(fullPath);
          return {
            name: dirent.name,
            path: fullPath,
            isDirectory: dirent.isDirectory(),
            size: stats.size,
            date: stats.mtime,
          };
        } catch (e) {
          return null; // Ignore files we can't access
        }
      }));

      // Filter out nulls and sort (Folders first)
      return items.filter(i => i !== null).sort((a, b) => {
        if (a.isDirectory === b.isDirectory) return a.name.localeCompare(b.name);
        return a.isDirectory ? -1 : 1;
      });

    } catch (error) {
      console.error(`Failed to read directory ${dirPath}:`, error);
      throw error; // Propagate error to renderer
    }
  });

  ipcMain.handle('open-path', async (event, itemPath) => {
     try {
       await shell.openPath(itemPath);
       return { success: true };
     } catch (e) {
       return { success: false, error: e.message };
     }
  });

  ipcMain.handle('create-folder', async (event, currentPath, folderName) => {
      try {
          const name = folderName || 'New Folder';
          const newPath = path.join(currentPath, name);

          if (fs.existsSync(newPath)) {
              return { success: false, error: 'Item already exists with this name.' };
          }

          await fsPromises.mkdir(newPath);
          return { success: true };
      } catch (e) {
          return { success: false, error: e.message };
      }
  });

  ipcMain.handle('create-file', async (event, currentPath, fileName) => {
    try {
        const name = fileName || 'New Text Document.txt';
        const newPath = path.join(currentPath, name);

        if (fs.existsSync(newPath)) {
            return { success: false, error: 'Item already exists with this name.' };
        }

        await fsPromises.writeFile(newPath, ''); // Create empty file
        return { success: true };
    } catch (e) {
        return { success: false, error: e.message };
    }
  });

  ipcMain.handle('delete-item', async (event, itemPath) => {
      try {
          await shell.trashItem(itemPath);
          return { success: true };
      } catch (e) {
          return { success: false, error: e.message };
      }
  });

  ipcMain.handle('rename-item', async (event, itemPath, newName) => {
    try {
        const dir = path.dirname(itemPath);
        const newPath = path.join(dir, newName);
        await fsPromises.rename(itemPath, newPath);
        return { success: true };
    } catch (e) {
        return { success: false, error: e.message };
    }
  });

  ipcMain.handle('move-item', async (event, sourcePath, destPath) => {
      try {
          await fsPromises.rename(sourcePath, destPath);
          return { success: true };
      } catch (e) {
          return { success: false, error: e.message };
      }
  });

  ipcMain.handle('copy-item', async (event, source, destFolder) => {
    try {
        const itemName = path.basename(source);
        let destPath = path.join(destFolder, itemName);
        
        // Prevent overwriting: append ' - Copy' if exists
        let counter = 0;
        while (fs.existsSync(destPath)) {
            counter++;
            const namePart = path.parse(itemName).name;
            const extPart = path.parse(itemName).ext;
            destPath = path.join(destFolder, `${namePart} - Copy${counter > 1 ? ` (${counter})` : ''}${extPart}`);
        }

        const stats = await fsPromises.stat(source);
        if (stats.isDirectory()) {
            await fsPromises.cp(source, destPath, { recursive: true });
        } else {
            await fsPromises.copyFile(source, destPath);
        }
        return { success: true };
    } catch (e) {
        return { success: false, error: e.message };
    }
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
