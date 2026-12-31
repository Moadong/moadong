import { useState, type ButtonHTMLAttributes } from 'react';
import * as Styled from './Button.styles';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  width?: string;
  animated?: boolean;
}

const Button = ({
  width,
  animated = false,
  type = 'button',
  children,
  onKeyDown,
  onKeyUp,
  onBlur,
  onTouchStart,
  onTouchEnd,
  onTouchCancel,
  ...rest
}: ButtonProps) => {
  // 터치 중에는 브라우저가 :active를 적용하지 않을 수 있다.
  const [touchPressed, setTouchPressed] = useState(false);
  const [keyPressed, setKeyPressed] = useState(false);
  const canAnimate = animated && !rest.disabled;

  // 입력 중 버튼이 비활성화되면 keyup·blur 또는 touchend·touchcancel이 전달되지 않을 수 있다.
  if (!canAnimate && (touchPressed || keyPressed)) {
    setTouchPressed(false);
    setKeyPressed(false);
  }

  return (
    <Styled.Button
      $animated={animated}
      $width={width}
      type={type}
      {...rest}
      data-touch-pressed={canAnimate && touchPressed ? '' : undefined}
      data-key-pressed={canAnimate && keyPressed ? '' : undefined}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (
          canAnimate &&
          !event.defaultPrevented &&
          (event.key === 'Enter' || event.key === ' ')
        ) {
          setKeyPressed(true);
        }
      }}
      onKeyUp={(event) => {
        if (event.key === 'Enter' || event.key === ' ') setKeyPressed(false);
        onKeyUp?.(event);
      }}
      onBlur={(event) => {
        setKeyPressed(false);
        onBlur?.(event);
      }}
      onTouchStart={(event) => {
        if (canAnimate) setTouchPressed(true);
        onTouchStart?.(event);
      }}
      onTouchEnd={(event) => {
        setTouchPressed(false);
        onTouchEnd?.(event);
      }}
      onTouchCancel={(event) => {
        setTouchPressed(false);
        onTouchCancel?.(event);
      }}
    >
      {animated ? <Styled.PressFace>{children}</Styled.PressFace> : children}
    </Styled.Button>
  );
};

export default Button;
