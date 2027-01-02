'use client';

import React, { useState } from 'react';
import { Share2 } from 'lucide-react';

export const ShareButton: React.FC<{ title: string }> = ({ title }) => {
  const [message, setMessage] = useState('');

  const share = async () => {
    const url = window.location.origin + window.location.pathname;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        setMessage('Lien copié');
      }
    } catch (error) {
      // Closing the share menu is not a failure
      if (!(error instanceof DOMException && error.name === 'AbortError')) setMessage('Copie impossible');
    }
  };

  return (
    <>
      <button onClick={share} className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm hover:bg-raised">
        <Share2 className="h-5 w-5" aria-hidden />
        Partager
      </button>
      <span role="status" className="text-gray-300">{message}</span>
    </>
  );
};
