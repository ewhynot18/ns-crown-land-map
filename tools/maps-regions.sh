# Province and territory boxes (west,south,east,north) for the street maps, a little wider than each so
# border towns are whole. Sourced by tools/build-maps.sh and tools/maps-estimate.sh.
declare -A BBOX=(
  [nb]="-69.10,44.55,-63.70,48.10"
  [pe]="-64.45,45.90,-61.90,47.10"
  [nl]="-67.90,46.50,-52.50,60.50"
  [qc]="-79.80,44.90,-57.00,62.70"
  [on]="-95.20,41.60,-74.30,56.90"
  [mb]="-102.10,48.90,-88.90,60.10"
  [sk]="-110.10,48.90,-101.30,60.10"
  [ab]="-120.10,48.90,-109.90,60.10"
  [bc]="-139.10,48.20,-114.00,60.10"
  [yt]="-141.10,59.90,-123.70,69.70"
  [nt]="-136.50,59.90,-101.90,78.90"
  [nu]="-121.00,51.60,-61.00,83.20"
)
declare -A NAME=( [nb]="New Brunswick" [pe]="Prince Edward Island" [nl]="Newfoundland and Labrador" [qc]="Quebec"
  [on]="Ontario" [mb]="Manitoba" [sk]="Saskatchewan" [ab]="Alberta" [bc]="British Columbia" [yt]="Yukon"
  [nt]="Northwest Territories" [nu]="Nunavut" )
