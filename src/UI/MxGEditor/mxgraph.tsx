import factory from 'mxgraph';
import { installStencilLabels } from '../../Infraestructure/Mxgraph/StencilLabels';

(window as any)['mxBasePath'] = 'assets/mxgraph';
// Avoid injecting broken requests to non-existent assets/mxgraph/css/common.css
// which would return index.html and fail strict MIME checks (X-Content-Type-Options: nosniff).
(window as any)['mxLoadStylesheets'] = false;
(window as any)['mxLoadResources'] = false;

const mx = factory({
  // not working see https://github.com/jgraph/mxgraph/issues/479
  mxBasePath: 'assets/mxgraph',
  mxLoadStylesheets: false,
  mxLoadResources: false,
});

installStencilLabels(mx);

export default mx;