import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface MarkdownPreviewProps {
  content: string;
  onToggleLine?: (lineNumber: number, nextChecked: boolean) => void;
}

export default function MarkdownPreview({ content, onToggleLine }: MarkdownPreviewProps) {
  return (
    <div className="slot-prose select-text">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          input(props) {
            const { type, checked, node, ...rest } = props;
            if (type !== 'checkbox') {
              return <input type={type} {...rest} />;
            }
            const line = node?.position?.start?.line;
            const isChecked = Boolean(checked);
            return (
              <input
                type="checkbox"
                checked={isChecked}
                disabled={false}
                onChange={() => {
                  if (line && onToggleLine) {
                    onToggleLine(line, !isChecked);
                  }
                }}
                className="cursor-pointer align-middle"
              />
            );
          },
        }}
      >
        {content || '*No notes written for this day yet.*'}
      </ReactMarkdown>
    </div>
  );
}
