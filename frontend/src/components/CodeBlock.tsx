import { useState } from 'react';
import type { ReactNode } from 'react';
import { CheckOutlined, CopyOutlined } from '@ant-design/icons';

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 回退到 execCommand
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

interface CodeBlockProps {
  language: string;
  children: ReactNode;
}

/** 代码块：语言标签 + 一键复制，高亮由 rehype-highlight 注入的 span 完成。 */
export default function CodeBlock({ language, children }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent<HTMLButtonElement>) => {
    const codeEl = e.currentTarget.closest('.code-block')?.querySelector('code');
    const text = codeEl?.textContent ?? '';
    const ok = await copyText(text);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <div className="code-block">
      <div className="code-block-header">
        <span className="code-block-lang">{language}</span>
        <button type="button" className="code-copy-btn" onClick={handleCopy} aria-label="复制代码">
          {copied ? <CheckOutlined /> : <CopyOutlined />}
          <span>{copied ? '已复制' : '复制'}</span>
        </button>
      </div>
      <pre className="code-block-pre">
        <code className={`hljs language-${language}`}>{children}</code>
      </pre>
    </div>
  );
}
