import { useEffect, useRef, useState } from 'react';
import { CheckIcon, CopyIcon } from './Icons.jsx';

function splitBlocks(rawText) {
  const lines = String(rawText ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n');
  const blocks = [];
  let buffer = [];
  let inCode = false;
  let language = '';

  const flushText = () => {
    if (buffer.length) {
      blocks.push({ type: 'text', text: buffer.join('\n') });
      buffer = [];
    }
  };

  for (const line of lines) {
    const fence = line.match(/^```\s*([\w.+-]*)\s*$/);
    if (fence) {
      if (!inCode) {
        flushText();
        inCode = true;
        language = fence[1] || '';
      } else {
        blocks.push({ type: 'code', language, code: buffer.join('\n') });
        buffer = [];
        inCode = false;
        language = '';
      }
      continue;
    }
    buffer.push(line);
  }

  if (inCode) blocks.push({ type: 'code', language, code: buffer.join('\n') });
  else flushText();
  return blocks;
}

function renderInline(text, keyPrefix) {
  const tokens = text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g).filter((token) => token !== '');
  return tokens.map((token, index) => {
    const key = `${keyPrefix}-${index}`;
    if (token.length > 2 && token.startsWith('`') && token.endsWith('`')) {
      return (
        <code className="inline-code" key={key}>
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.length > 4 && token.startsWith('**') && token.endsWith('**')) {
      return <strong key={key}>{token.slice(2, -2)}</strong>;
    }
    return <span key={key}>{token}</span>;
  });
}

function TextBlock({ text, blockIndex }) {
  const lines = text.split('\n');
  const nodes = [];
  let listType = null;
  let listItems = [];

  const flushList = () => {
    if (!listType) return;
    const Tag = listType === 'ol' ? 'ol' : 'ul';
    nodes.push(
      <Tag className="rt-list" key={`list-${blockIndex}-${nodes.length}`}>
        {listItems.map((item, index) => (
          <li key={`li-${index}`}>{renderInline(item, `li-${blockIndex}-${index}`)}</li>
        ))}
      </Tag>,
    );
    listType = null;
    listItems = [];
  };

  lines.forEach((line, lineIndex) => {
    const trimmed = line.trim();
    if (!trimmed) {
      flushList();
      nodes.push(<div className="rt-gap" key={`gap-${lineIndex}`} />);
      return;
    }
    const heading = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      flushList();
      const level = Math.min(heading[1].length + 1, 4);
      const Tag = `h${level}`;
      nodes.push(
        <Tag className={`rt-heading rt-h${level}`} key={`h-${lineIndex}`}>
          {renderInline(heading[2], `h-${lineIndex}`)}
        </Tag>,
      );
      return;
    }
    const unordered = trimmed.match(/^[-*•]\s+(.+)$/);
    if (unordered) {
      if (listType && listType !== 'ul') flushList();
      listType = 'ul';
      listItems.push(unordered[1]);
      return;
    }
    const ordered = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (ordered) {
      if (listType && listType !== 'ol') flushList();
      listType = 'ol';
      listItems.push(ordered[1]);
      return;
    }
    flushList();
    const quote = trimmed.match(/^>\s?(.*)$/);
    if (quote) {
      nodes.push(
        <blockquote className="rt-quote" key={`q-${lineIndex}`}>
          {renderInline(quote[1], `q-${lineIndex}`)}
        </blockquote>,
      );
      return;
    }
    nodes.push(
      <p className="rt-p" key={`p-${lineIndex}`}>
        {renderInline(line, `p-${lineIndex}`)}
      </p>,
    );
  });
  flushList();
  return <>{nodes}</>;
}

function CodeBlock({ language, code, blockIndex }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      // Si el portapapeles no está disponible, no interrumpimos la lectura.
    }
  };

  return (
    <div className="code-block">
      <div className="code-head">
        <span>{language || 'código'}</span>
        <button type="button" className="copy-btn" onClick={copy} aria-label="Copiar código">
          {copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
          {copied ? 'Copiado' : 'Copiar'}
        </button>
      </div>
      <pre tabIndex={0} aria-label={`Bloque de código ${blockIndex + 1}`}>
        <code>{code}</code>
      </pre>
    </div>
  );
}

/**
 * Renderizador seguro y ligero para las respuestas de los agentes:
 * texto, listas, negritas, código en línea y bloques cercados. Nunca
 * interpreta HTML crudo.
 */
export default function RichText({ text }) {
  const blocks = splitBlocks(text);
  return (
    <div className="rich-text">
      {blocks.map((block, index) =>
        block.type === 'code' ? (
          <CodeBlock key={`code-${index}`} language={block.language} code={block.code} blockIndex={index} />
        ) : (
          <TextBlock key={`text-${index}`} text={block.text} blockIndex={index} />
        ),
      )}
    </div>
  );
}
