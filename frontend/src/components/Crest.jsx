export default function Crest({ className = '', size = 56 }) {
  return (
    <img
      className={`crest-logo${className ? ` ${className}` : ''}`}
      src="/logo.svg"
      width={size}
      height={size}
      alt="Ara University logo"
      draggable={false}
    />
  );
}
