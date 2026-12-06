import React from 'react';
import {
  Folder,
  FileText,
  FileSpreadsheet,
  Presentation,
  Image,
  Video,
  Music,
  Archive,
  Code2,
  File,
} from 'lucide-react';
import type { FileCategory } from './types';

interface FileIconProps {
  type: FileCategory;
  size?: number;
  className?: string;
}

const ICON_COMPONENTS: Record<FileCategory, React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>> = {
  folder: Folder,
  pdf: FileText,
  document: FileText,
  spreadsheet: FileSpreadsheet,
  presentation: Presentation,
  image: Image,
  video: Video,
  audio: Music,
  archive: Archive,
  code: Code2,
  file: File,
};

export const FileIcon: React.FC<FileIconProps> = React.memo(
  ({ type, size = 18, className }) => {
    const Icon = ICON_COMPONENTS[type] ?? File;
    const classes = className
      ? `icon-type-${type} ${className}`
      : `icon-type-${type}`;

    return <Icon size={size} strokeWidth={1.75} className={classes} />;
  }
);

FileIcon.displayName = 'FileIcon';
