// An old request cannot overwrite another device, a newer action or another session.
export function acceptReportResponse(start,current){
 return !current.busy && current.loggedIn && start.epoch===current.epoch && start.token===current.token && start.id===current.selectedId && start.id===current.activeId;
}
