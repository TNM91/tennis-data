import {createRoot} from 'react-dom/client'
import TiqTacticalStudio from '../../components/tactical/TiqTacticalStudio'
import {TacticalStudioPlatformContext,type TacticalStudioPlatform} from '../../components/tactical/TiqStudioPlatform'
import VideoReviewClient from '../../app/video-review/video-review-client'
import type {VideoReviewPlatform} from '../../components/video/VideoReviewPlatform'

// Both editors share a single, installed renderer. A mounted root and its
// account-bound platform always belong to the requesting dialog.
export function renderTactics(host:HTMLElement,platform:TacticalStudioPlatform){
 const root=createRoot(host)
 root.render(<TacticalStudioPlatformContext.Provider value={platform}><TiqTacticalStudio/></TacticalStudioPlatformContext.Provider>)
 return root
}

export function renderVideo(host:HTMLElement,platform:VideoReviewPlatform){
 const root=createRoot(host)
 root.render(<VideoReviewClient platform={platform}/>)
 return root
}
