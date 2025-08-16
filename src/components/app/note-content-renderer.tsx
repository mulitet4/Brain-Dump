'use client';

import parse from 'html-react-parser';

interface NoteContentRendererProps {
  content: string;
  className?: string;
}

export default function NoteContentRenderer({ 
  content,
  className = ''
}: NoteContentRendererProps) {
  return (
    <div className={`prose prose-sm max-w-none note-content ${className}`}>
      {content ? parse(content) : ''}
    </div>
  );
}
