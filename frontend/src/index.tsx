import './instrument';
import ReactDOM from 'react-dom/client';
import App from './App';
import { runFlagDeliveryCheck } from './experiments/flagDeliveryCheck';
import { cleanupMainRedesignExperiment } from './utils/cleanupMainRedesignExperiment';
import { initializeClarity, initializeMixpanel } from './utils/initSDK';
import { registerStaleChunkReload } from './utils/reloadOnStaleChunk';

// 지연 청크는 첫 렌더부터 받으므로 렌더 전에 건다.
registerStaleChunkReload();
initializeMixpanel();
initializeClarity();
cleanupMainRedesignExperiment();
// 렌더를 막지 않는다. initializeMixpanel()의 identify 이후에 불러야 웹뷰 distinct_id로 잰다
void runFlagDeliveryCheck();

if (import.meta.env.DEV) {
  window.navermap_authFailure = function () {
    console.error('Naver Map Error 인증 실패');
  };
}

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement,
);
root.render(<App />);
