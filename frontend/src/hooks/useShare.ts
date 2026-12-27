import useDevice from '@/hooks/useDevice';
import isInAppWebView from '@/utils/isInAppWebView';
import { requestShare } from '@/utils/webviewBridge';

interface SharePayload {
  title: string;
  text: string;
  url: string;
}

/** 실제로 시도한 공유 경로. 성공 여부는 아니다(시트 취소도 web_share, 복사 실패도 clipboard). */
export type ShareMethod = 'rn_webview_share' | 'web_share' | 'clipboard';

const isRNWebView = isInAppWebView();

const useShare = () => {
  const { isMobile } = useDevice();

  const handleShare = async ({
    title,
    text,
    url,
  }: SharePayload): Promise<ShareMethod> => {
    if (isRNWebView) {
      const isSent = requestShare({ title, text, url });
      if (isSent) return 'rn_webview_share';
    }

    const shareData = { text };

    if (isMobile && navigator.share && !isRNWebView) {
      try {
        await navigator.share(shareData);
        return 'web_share';
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError')
          return 'web_share';
        try {
          await navigator.clipboard.writeText(text);
          alert('링크가 복사되었습니다.');
        } catch {
          alert('공유하기에 실패했습니다.');
        }
        return 'clipboard';
      }
    } else {
      try {
        await navigator.clipboard.writeText(text);
        alert('링크가 복사되었습니다.');
      } catch {
        alert('공유하기에 실패했습니다.');
      }
      return 'clipboard';
    }
  };

  return { handleShare };
};

export default useShare;
