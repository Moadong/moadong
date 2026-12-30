import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import InstallQrPopover from './InstallQrPopover';

const onOpen = jest.fn();

const renderPopover = () => {
  render(
    <InstallQrPopover
      onOpen={onOpen}
      renderTrigger={(triggerProps) => (
        <button {...triggerProps}>앱 다운로드</button>
      )}
    />,
  );
  return screen.getByRole('button', { name: '앱 다운로드' });
};

const expectOpen = (trigger: HTMLElement, open: boolean) =>
  expect(trigger).toHaveAttribute('aria-expanded', String(open));

describe('InstallQrPopover', () => {
  beforeEach(() => onOpen.mockClear());

  it('onOpen은 열 때만 부르고, 다시 눌러 닫을 때는 부르지 않는다', () => {
    const trigger = renderPopover();

    fireEvent.click(trigger);
    expectOpen(trigger, true);
    expect(onOpen).toHaveBeenCalledTimes(1);

    fireEvent.click(trigger);
    expectOpen(trigger, false);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['ESC', () => fireEvent.keyDown(document, { key: 'Escape' })],
    ['바깥 클릭', () => fireEvent.mouseDown(document.body)],
    ['스크롤', () => fireEvent.scroll(window)],
  ])('%s(으)로 닫힌다', (_, close) => {
    const trigger = renderPopover();
    fireEvent.click(trigger);
    expectOpen(trigger, true);

    close();

    expectOpen(trigger, false);
  });

  it('카드 안을 누르면 그대로 있고, 닫기 버튼을 누르면 닫힌다', async () => {
    const trigger = renderPopover();
    fireEvent.click(trigger);

    fireEvent.mouseDown(await screen.findByText(/QR코드를 스캔하면/));
    expectOpen(trigger, true);

    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    expectOpen(trigger, false);
  });
});
