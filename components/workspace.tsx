import { Operations, type Props } from "./operations";
export function Workspace(props: Props & { supplier?: boolean }) {
  return <Operations {...props} overview />;
}
