import fs from 'fs';
import path from 'path';
import { CreateFolderResult, MonitoredFolderStatus } from '../types';
import { sanitizeFolderName } from '../ipc/validators';

export class FolderManagerService {
  createNewFolder(parentFolder: string, rawFolderName: string): CreateFolderResult {
    try {
      const normalizedParent = path.normalize(parentFolder);
      if (!fs.existsSync(normalizedParent)) {
        return {
          success: false,
          error: 'Selected parent folder does not exist.'
        };
      }

      const safeName = sanitizeFolderName(rawFolderName);
      const targetPath = path.join(normalizedParent, safeName);

      if (fs.existsSync(targetPath)) {
        const stat = fs.statSync(targetPath);
        if (stat.isDirectory()) {
          return {
            success: true,
            createdPath: targetPath
          };
        }
        return {
          success: false,
          error: 'A file with that name already exists in this folder.'
        };
      }

      fs.mkdirSync(targetPath, { recursive: true });
      return {
        success: true,
        createdPath: targetPath
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Unable to create folder.'
      };
    }
  }

  getMonitoredStatuses(folders: string[], defaultFolders: string[]): MonitoredFolderStatus[] {
    const defaultSet = new Set(defaultFolders.map((f) => path.normalize(f).toLowerCase()));
    return folders.map((folder) => {
      const norm = path.normalize(folder);
      const isDefault = defaultSet.has(norm.toLowerCase());
      try {
        if (!fs.existsSync(norm)) {
          return {
            path: norm,
            exists: false,
            readable: false,
            isDefault,
            error: 'Folder not found'
          };
        }
        const stat = fs.statSync(norm);
        if (!stat.isDirectory()) {
          return {
            path: norm,
            exists: false,
            readable: false,
            isDefault,
            error: 'Path is not a directory'
          };
        }
        fs.accessSync(norm, fs.constants.R_OK);
        return {
          path: norm,
          exists: true,
          readable: true,
          isDefault
        };
      } catch (err) {
        return {
          path: norm,
          exists: true,
          readable: false,
          isDefault,
          error: err instanceof Error ? err.message : 'Permission error'
        };
      }
    });
  }
}
