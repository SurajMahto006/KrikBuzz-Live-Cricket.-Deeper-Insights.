import horizontalLogo from '../../assets/krikbuzz-logo-horizontal.png';
import symbolLogo from '../../assets/krikbuzz-symbol.png';

interface BrandMarkProps {
  variant?: 'responsive' | 'horizontal' | 'symbol';
  size?: 'xs' | 'sm' | 'md';
  showTagline?: boolean;
}

const HORIZONTAL_HEIGHT = {
  xs: 'h-5',
  sm: 'h-7',
  md: 'h-9',
};

const SYMBOL_HEIGHT = {
  xs: 'h-6',
  sm: 'h-7',
  md: 'h-8',
};

export function BrandMark({
  variant = 'responsive',
  size = 'md',
  showTagline = false,
}: BrandMarkProps) {
  const horizClass = `${HORIZONTAL_HEIGHT[size]} w-auto shrink-0 object-contain select-none`;
  const symClass = `${SYMBOL_HEIGHT[size]} w-auto shrink-0 object-contain select-none`;

  return (
    <div className="inline-flex shrink-0 items-center">
      {variant === 'horizontal' ? (
        <img
          src={horizontalLogo}
          alt="KrikBuzz"
          width={907}
          height={307}
          className={horizClass}
        />
      ) : variant === 'symbol' ? (
        <img
          src={symbolLogo}
          alt="KrikBuzz"
          width={290}
          height={307}
          className={symClass}
        />
      ) : (
        <>
          <img
            src={symbolLogo}
            alt="KrikBuzz"
            width={290}
            height={307}
            className={`${symClass} sm:hidden`}
          />
          <img
            src={horizontalLogo}
            alt="KrikBuzz"
            width={907}
            height={307}
            className={`hidden ${horizClass} sm:block`}
          />
        </>
      )}
      {showTagline ? <span className="sr-only">Live Cricket. Deeper Insights.</span> : null}
    </div>
  );
}
