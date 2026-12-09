package session

import (
	"net/netip"
	"slices"
	"strings"
	"time"

	"git.lunarlabs.dev/flavor/flavor/internal/domain"
	"tailscale.com/ipn/ipnstate"
	"tailscale.com/tailcfg"
	"tailscale.com/types/dnstype"
)

func projectStatus(st *ipnstate.Status) EngineStatus {
	if st == nil {
		return EngineStatus{}
	}
	out := EngineStatus{
		BackendState: st.BackendState,
		AuthURL:      st.AuthURL,
		TailscaleIPs: append([]netip.Addr(nil), st.TailscaleIPs...),
		Health:       append([]string(nil), st.Health...),
	}
	if st.Self != nil {
		self := projectPeer(st.Self)
		out.Self = &self
	}
	for _, p := range st.Peer {
		if p == nil {
			continue
		}
		out.Peers = append(out.Peers, projectPeer(p))
	}
	if st.ExitNodeStatus != nil {
		out.ExitNode = domain.NodeID(strings.TrimSpace(string(st.ExitNodeStatus.ID)))
	}
	return out
}

func projectPeer(p *ipnstate.PeerStatus) EnginePeer {
	id := domain.NodeID(strings.TrimSpace(string(p.ID)))
	return EnginePeer{
		NodeID:         id,
		Hostname:       p.HostName,
		DNSName:        strings.TrimSuffix(p.DNSName, "."),
		Addresses:      append([]netip.Addr(nil), p.TailscaleIPs...),
		Online:         p.Online,
		LastSeen:       p.LastSeen.UTC(),
		OS:             p.OS,
		Tags:           tags(p),
		Routes:         routes(p),
		ExitNodeOption: p.ExitNodeOption,
		RxBytes:        p.RxBytes,
		TxBytes:        p.TxBytes,
	}
}

func projectDNS(cfg *tailcfg.DNSConfig) domain.NetworkDNS {
	if cfg == nil {
		return domain.NetworkDNS{}
	}
	var out domain.NetworkDNS
	var records []domain.DNSRecord
	for _, r := range cfg.ExtraRecords {
		if r.Type != "" && r.Type != "A" && r.Type != "AAAA" {
			continue
		}
		addr, err := netip.ParseAddr(strings.TrimSpace(r.Value))
		if err != nil {
			continue
		}
		records = append(records, domain.DNSRecord{Name: r.Name, Addresses: []netip.Addr{addr}})
	}
	out.Records = domain.MergeDNSRecords(records)
	for suffix, resolvers := range cfg.Routes {
		r := domain.DNSRoute{Suffix: domain.NormalizeDNSName(suffix)}
		for _, res := range resolvers {
			if a, ok := resolverAddr(res); ok && !slices.Contains(r.Resolvers, a) {
				r.Resolvers = append(r.Resolvers, a)
			}
		}
		if r.Suffix != "" && len(r.Resolvers) > 0 {
			out.Routes = append(out.Routes, r)
		}
	}
	slices.SortFunc(out.Routes, func(a, b domain.DNSRoute) int { return strings.Compare(a.Suffix, b.Suffix) })
	for _, d := range cfg.Domains {
		if d = domain.NormalizeDNSName(d); d != "" && !slices.Contains(out.SearchDomains, d) {
			out.SearchDomains = append(out.SearchDomains, d)
		}
	}
	return out
}

func resolverAddr(r *dnstype.Resolver) (netip.AddrPort, bool) {
	if r == nil {
		return netip.AddrPort{}, false
	}
	if ap, err := netip.ParseAddrPort(r.Addr); err == nil {
		return netip.AddrPortFrom(ap.Addr().Unmap(), ap.Port()), true
	}
	if a, err := netip.ParseAddr(r.Addr); err == nil {
		return netip.AddrPortFrom(a.Unmap(), 53), true
	}
	return netip.AddrPort{}, false
}

func routes(p *ipnstate.PeerStatus) []netip.Prefix {
	if p.PrimaryRoutes == nil {
		return nil
	}
	var out []netip.Prefix
	for _, r := range p.PrimaryRoutes.All() {
		if r.IsValid() && r.Bits() > 0 {
			out = append(out, r.Masked())
		}
	}
	return out
}

// statusApprovedRoutes is approvedRoutes for a node seen through ipnstate.
func statusApprovedRoutes(self *ipnstate.PeerStatus) []netip.Prefix {
	var allowed []netip.Prefix
	if self.AllowedIPs != nil {
		allowed = append(allowed, self.AllowedIPs.AsSlice()...)
	}
	if self.PrimaryRoutes != nil {
		allowed = append(allowed, self.PrimaryRoutes.AsSlice()...)
	}
	addrs := make([]netip.Prefix, 0, len(self.TailscaleIPs))
	for _, a := range self.TailscaleIPs {
		addrs = append(addrs, netip.PrefixFrom(a, a.BitLen()))
	}
	return approvedRoutes(allowed, addrs)
}

func approvedRoutes(allowed []netip.Prefix, addrs []netip.Prefix) []netip.Prefix {
	var out []netip.Prefix
	for _, r := range allowed {
		if r.IsValid() && !slices.Contains(addrs, r) && !slices.Contains(out, r.Masked()) {
			out = append(out, r.Masked())
		}
	}
	return out
}

var notInternet = []netip.Prefix{
	netip.MustParsePrefix("0.0.0.0/8"),
	netip.MustParsePrefix("192.0.0.0/24"),
	netip.MustParsePrefix("192.0.2.0/24"),
	netip.MustParsePrefix("198.18.0.0/15"),
	netip.MustParsePrefix("198.51.100.0/24"),
	netip.MustParsePrefix("203.0.113.0/24"),
	netip.MustParsePrefix("240.0.0.0/4"),
	netip.MustParsePrefix("100::/64"),
	netip.MustParsePrefix("2001:2::/48"),
	netip.MustParsePrefix("2001:db8::/32"),
	netip.MustParsePrefix("3fff::/20"),
}

func forwardable(a netip.Addr, advertised []netip.Prefix, local func() []netip.Addr) bool {
	a = a.Unmap()
	if !a.IsValid() || a.IsLoopback() || a.IsUnspecified() || a.IsMulticast() || a.IsLinkLocalUnicast() || slices.ContainsFunc(domain.TailnetPrefixes, func(p netip.Prefix) bool { return p.Contains(a) }) {
		return false
	}
	if slices.Contains(local(), a) {
		return false
	}
	if slices.ContainsFunc(advertised, func(p netip.Prefix) bool { return p.Bits() > 0 && p.Contains(a) }) {
		return true
	}
	if !slices.ContainsFunc(advertised, func(p netip.Prefix) bool { return p.Bits() == 0 && p.Addr().Is4() == a.Is4() }) {
		return false
	}
	return a.IsGlobalUnicast() && !a.IsPrivate() && !slices.ContainsFunc(notInternet, func(p netip.Prefix) bool { return p.Contains(a) })
}

func offersExitNode(routes []netip.Prefix) bool {
	return slices.Contains(routes, exitRoutes[0]) && slices.Contains(routes, exitRoutes[1])
}

var exitRoutes = []netip.Prefix{netip.MustParsePrefix("0.0.0.0/0"), netip.MustParsePrefix("::/0")}

func projectAdvertised(snap EngineStatus) []domain.AdvertisedRoute {
	var routes []domain.AdvertisedRoute
	for _, r := range snap.AdvertisedRoutes {
		if !r.IsValid() || r.Bits() == 0 {
			continue
		}
		r = r.Masked()
		if slices.ContainsFunc(routes, func(a domain.AdvertisedRoute) bool { return a.Prefix == r }) {
			continue
		}
		routes = append(routes, domain.AdvertisedRoute{Prefix: r, Approved: slices.Contains(snap.ApprovedRoutes, r)})
	}
	slices.SortFunc(routes, func(a, b domain.AdvertisedRoute) int { return a.Prefix.Compare(b.Prefix) })
	return routes
}

func tags(p *ipnstate.PeerStatus) []string {
	if p.Tags == nil || p.Tags.Len() == 0 {
		return nil
	}
	return p.Tags.AsSlice()
}

func connectedInvariant(snap EngineStatus) bool {
	if snap.BackendState != "Running" {
		return false
	}
	if len(snap.TailscaleIPs) == 0 {
		return false
	}
	if snap.Self == nil || snap.Self.NodeID == "" {
		return false
	}
	return true
}

func mapConnectionState(snap EngineStatus, hadAuthPrompt bool) domain.NetworkConnectionState {
	switch snap.BackendState {
	case "NeedsLogin":
		if hadAuthPrompt || snap.AuthURL != "" {
			return domain.StateAuthenticating
		}
		return domain.StateConnecting
	case "NeedsMachineAuth":
		return domain.StateAwaitingApproval
	case "Starting":
		return domain.StateConnecting
	case "Running":
		if connectedInvariant(snap) {
			if len(snap.Health) > 0 {
				return domain.StateDegraded
			}
			return domain.StateConnected
		}
		return domain.StateConnecting
	case "Stopped":
		return domain.StateDisconnected
	case "NoState":
		return domain.StateConnecting
	default:
		return domain.StateConnecting
	}
}

func deviceEqual(a, b domain.Device) bool {
	if a.ID != b.ID || a.Hostname != b.Hostname || a.DNSName != b.DNSName || a.Online != b.Online || a.Local != b.Local || a.OS != b.OS || !slices.Equal(a.Tags, b.Tags) || !slices.Equal(a.Routes, b.Routes) || a.ExitNodeOption != b.ExitNodeOption || a.ExitNode != b.ExitNode {
		return false
	}
	if !a.LastSeen.Equal(b.LastSeen) {
		return false
	}
	if len(a.Addresses) != len(b.Addresses) {
		return false
	}
	for i := range a.Addresses {
		if a.Addresses[i] != b.Addresses[i] {
			return false
		}
	}
	return true
}

func cloneDevice(d domain.Device) domain.Device {
	out := d
	if d.Addresses != nil {
		out.Addresses = append([]netip.Addr(nil), d.Addresses...)
	}
	out.Tags = slices.Clone(d.Tags)
	out.Routes = slices.Clone(d.Routes)
	if !d.LastSeen.IsZero() {
		out.LastSeen = d.LastSeen.UTC()
	}
	return out
}

func cloneLocalNode(n domain.LocalNode) domain.LocalNode {
	out := n
	if n.Addresses != nil {
		out.Addresses = append([]netip.Addr(nil), n.Addresses...)
	}
	out.Routes = slices.Clone(n.Routes)
	return out
}

func cloneAuthPrompt(p *domain.AuthPrompt) *domain.AuthPrompt {
	if p == nil {
		return nil
	}
	c := *p
	return &c
}

func nowUTC() time.Time { return time.Now().UTC() }
