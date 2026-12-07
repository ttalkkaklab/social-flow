import { manageProject } from '../dist/project.js';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { evaluateWindowScript } from '../../skills/_shared/scenes-vm.js';
import { cameraReviewPacket, recordSceneCameraReview } from '../dist/scene-camera-review.js';

// Media and routing fixtures start after editorial review. Use the production receipt format
// so those tests still exercise its revision and shot coverage checks.
export function reviewedFixture(episode, board, sceneNo) {
  const filename = join(episode,'storyboard','scenes.js');
  board ??= evaluateWindowScript(readFileSync(filename,'utf8'), {filename});
  const scenes = sceneNo === undefined ? new Set((board.SCENES || []).map(shot => shot.scene).filter(Number.isInteger)) : [sceneNo];
  for (const no of scenes) {
    const packet = cameraReviewPacket(episode, board, no);
    if (packet.status === 'ready') continue;
    const unresolved = new Set(packet.cameraCoverage.unresolvedShotIds);
    const assessments = packet.shots.map(shot => ({shotIds:[shot.id],
        observation:'The opening and landing match the fixture action.',
        alternative:'A held shot would keep the opening composition.',
        reason:unresolved.has(shot.id) ? 'Preserve the legacy fixture’s model-directed shot.' : 'Keep the camera coverage specified by this test.',
        ...(unresolved.has(shot.id) && packet.cameraCoverage.allowsModelDiscretion ? {modelDiscretion:true} : {})}));
    recordSceneCameraReview(episode, board, no, packet.revision, {
      reviewer:'Independent fixture reviewer', independent:true, verdict:'ready', assessments,
    });
  }
}
export const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=', 'base64');
export function setupProject(root, models = {}) {
  manageProject({ action: 'select', workspace: root, request: 'Use this fixture directory' });
  return manageProject({ action:'init', workspace:root, request:'Use these fixture choices', profileMarkdown:'---\nname: Fixture\nslug: c\n---\n# Fixture channel\n', settings:{
    project:{name:'Fixture',channel:'c'}, videoType:{id:'drama'},
    models:{image:{engine:'host',host:'codex',model:'host-managed'},video:{engine:'seedance',model:'dreamina-seedance-2-0-260128',resolution:'720p'},speech:{engine:'none'},music:{engine:'none'},...models},
    style:{preset:'webtoon'},production:{mode:'video_50',renderRatioVersion:1,format:'shorts-9x16',episodeBudgetUsd:5},
    sns:Object.fromEntries(['threads','instagram','facebook','youtube'].map(p=>[p,{enabled:false,status:'disabled'}])),
  }});
}
