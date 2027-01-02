// One-off survey: the licence named on the Province's water feature layers. Reads only.
const UA = {"User-Agent":"ns-hunting-app data survey (GitHub Actions)"};
for(const id of ["h8jb-hzrm", "fpca-jrmt", "458x-dmz3"]){
  const m = await (await fetch("https://data.novascotia.ca/api/views/" + id + ".json", {headers:UA})).json();
  console.log("META", id, m.name, "| licence", JSON.stringify(m.license), m.licenseId, "| updated", new Date((m.rowsUpdatedAt || 0) * 1000).toISOString().slice(0, 10));
}
