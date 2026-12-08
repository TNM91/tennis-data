import { sandboxCompetitionDb } from './sandbox-competition-db'

export async function googleOrganizerDb(activate=true,options:{parentEnvironment?:boolean;metadataRead?:boolean}={}){
  const fixture=await sandboxCompetitionDb({parentEnvironment:false,metadataRead:false})
  try{
    // The organizer snapshot deliberately omits legacy columns. Existing
    // audited-schema tests cover the full erasure catalog; retain Google's
    // actual catalog wrapper and the actual organizer policies in this fixture.
    await fixture.db.exec(`create or replace function public.account_erasure_catalog_ready() returns boolean language sql stable security definer set search_path='' as $$with legacy_checks as (select true ready) select ready from legacy_checks;$$`)
    for(const name of ['20261114001100_apple_pro_membership','20261123000100_google_pro_purchase_fulfillment',
      '20261123000200_google_pro_notifications','20261202004000_google_event_delivery',
      '20261202005000_google_purchase_lifecycle','20261202006000_google_legacy_test_recovery'])await fixture.migration(name)
    if(activate)await fixture.migration('20261208000100_google_private_organizers')
    if(options.parentEnvironment!==false)await fixture.migration('20261208000200_tournament_parent_purchase_environment')
    if(options.metadataRead!==false)await fixture.migration('20261208000300_native_tournament_environment_read')
    return fixture
  }catch(error){await fixture.close();throw error}
}
