import { GlobalOutlined, LinkOutlined } from '@ant-design/icons';
import type { SearchReference } from '../types';

interface SearchCardsProps {
  results: SearchReference[];
}

/** 联网搜索来源卡片。 */
export default function SearchCards({ results }: SearchCardsProps) {
  if (!results.length) return null;
  return (
    <div className="search-block">
      <div className="search-block-title">
        <GlobalOutlined />
        <span>已联网搜索 · 找到 {results.length} 个相关来源</span>
      </div>
      <div className="search-grid">
        {results.map((item, index) => (
          <a
            key={`${item.url}-${index}`}
            className="search-card"
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            <div className="search-card-site">
              <GlobalOutlined />
              <span>{item.site}</span>
              <LinkOutlined className="search-card-link-icon" />
            </div>
            <div className="search-card-title">{item.title}</div>
            <div className="search-card-snippet">{item.snippet}</div>
          </a>
        ))}
      </div>
    </div>
  );
}
