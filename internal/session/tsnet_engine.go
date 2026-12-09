package session

import (
	"context"
	"fmt"
	"log/slog"
	"net"
	"net/netip"
	"regexp"
	"slices"
	"sync"
	"time"

	"git.lunarlabs.dev/flavor/flavor/internal/domain"
	"git.lunarlabs.dev/flavor/flavor/internal/logging"
	"git.lunarlabs.dev/flavor/flavor/internal/provider"
	"git.lunarlabs.dev/flavor/flavor/internal/relay"
	"tailscale.com/client/local"
	"tailscale.com/ipn"
	"tailscale.com/tailcfg"
	"tailscale.com/tsnet"
	"tailscale.com/types/logger"
)

type tsnetEngine struct {
	srv *tsnet.Server
	lc  *local.Client
	log *slog.Logger

	mu         sync.Mutex
	dns        domain.NetworkDNS
	approved   []netip.Prefix
	advertised []netip.Prefix
}

func newTsnetEngine(cfg provider.ResolvedSessionConfig, authKey string, log *slog.Logger) (Engine, error) {
	if cfg.StateDir == "" || cfg.NodeHostname == "" {
		return nil, ErrInvalidConfig
	}
	if !processEnvPrepared() {
		return nil, ErrUnpreparedEnv
	}
	srv := &tsnet.Server{
		Dir:       cfg.StateDir,
		Hostname:  cfg.NodeHostname,
		AuthKey:   authKey,
		Ephemeral: false,
		UserLogf:  tsnetUserLogf(log.With("network_id", cfg.NetworkID, "provider", cfg.Provider)),
		Logf:      logger.Discard,
	}
	if cfg.ControlURL != "" {
		srv.ControlURL = cfg.ControlURL
	}
	e := &tsnetEngine{srv: srv, log: log.With("network_id", cfg.NetworkID, "provider", cfg.Provider)}
	srv.RegisterFallbackTCPHandler(e.forward)
	return e, nil
}

func (e *tsnetEngine) forward(_, dst netip.AddrPort) (func(net.Conn), bool) {
	local, err := hostAddrs()
	if err != nil {
		return nil, false
	}
	e.mu.Lock()
	ok := forwardable(dst.Addr(), e.advertised, func() []netip.Addr { return local })
	e.mu.Unlock()
	if !ok {
		return nil, false
	}
	return func(c net.Conn) {
		defer c.Close()
		ctx, cancel := context.WithTimeout(context.Background(), forwardDialTimeout)
		up, err := new(net.Dialer).DialContext(ctx, "tcp", dst.String())
		cancel()
		if err != nil {
			return
		}
		relay.Pipe(c, up)
	}, true
}

const forwardDialTimeout = 30 * time.Second

func hostAddrs() ([]netip.Addr, error) {
	addrs, err := net.InterfaceAddrs()
	if err != nil {
		return nil, err
	}
	var out []netip.Addr
	for _, a := range addrs {
		var ip net.IP
		switch v := a.(type) {
		case *net.IPNet:
			ip = v.IP
		case *net.IPAddr:
			ip = v.IP
		default:
			return nil, fmt.Errorf("unexpected interface address %T", a)
		}
		addr, ok := netip.AddrFromSlice(ip)
		if !ok {
			return nil, fmt.Errorf("invalid interface address %v", a)
		}
		out = append(out, addr.Unmap())
	}
	return out, nil
}

var tsnetSecrets = regexp.MustCompile(`(?i)[a-z][a-z0-9+.-]*://\S+|\b(?:tskey|hskey)-\S+|\b(?:[a-z]+key|nlpriv|nlpub|chalpriv):[0-9a-f]+|\b[0-9a-f]{32,}\b|[a-z0-9_-]{40,}`)

func tsnetUserLogf(log *slog.Logger) logger.Logf {
	return func(format string, args ...any) {
		log.Debug("tsnet", "line", tsnetSecrets.ReplaceAllString(fmt.Sprintf(format, args...), logging.Redacted))
	}
}

func (e *tsnetEngine) Start() error {
	if err := e.srv.Start(); err != nil {
		return err
	}
	lc, err := e.srv.LocalClient()
	if err != nil {
		_ = e.srv.Close()
		return err
	}
	if _, err := lc.EditPrefs(context.Background(), &ipn.MaskedPrefs{Prefs: ipn.Prefs{RouteAll: true}, RouteAllSet: true}); err != nil {
		_ = e.srv.Close()
		return fmt.Errorf("accept subnet routes: %w", err)
	}
	e.lc = lc
	return nil
}

func (e *tsnetEngine) Close() error {
	return e.srv.Close()
}

func (e *tsnetEngine) Dial(ctx context.Context, network, address string) (net.Conn, error) {
	return e.srv.Dial(ctx, network, address)
}

func (e *tsnetEngine) SetExitNode(ctx context.Context, id domain.NodeID) error {
	if e.lc == nil {
		return fmt.Errorf("local client unavailable")
	}
	_, err := e.lc.EditPrefs(ctx, &ipn.MaskedPrefs{
		Prefs:           ipn.Prefs{ExitNodeID: tailcfg.StableNodeID(id)},
		ExitNodeIDSet:   true,
		ExitNodeIPSet:   true,
		AutoExitNodeSet: true,
	})
	return err
}

func (e *tsnetEngine) SetAdvertisedRoutes(ctx context.Context, routes []netip.Prefix) error {
	if e.lc == nil {
		return fmt.Errorf("local client unavailable")
	}
	prefs, err := e.lc.EditPrefs(ctx, &ipn.MaskedPrefs{
		Prefs:              ipn.Prefs{AdvertiseRoutes: routes},
		AdvertiseRoutesSet: true,
	})
	if err == nil {
		e.mu.Lock()
		e.advertised = slices.Clone(prefs.AdvertiseRoutes)
		e.mu.Unlock()
	}
	return err
}

func (e *tsnetEngine) ClearAuthKey() {
	e.srv.AuthKey = ""
}

func (e *tsnetEngine) Status(ctx context.Context) (EngineStatus, error) {
	if e.lc == nil {
		return EngineStatus{}, fmt.Errorf("local client unavailable")
	}
	st, err := e.lc.Status(ctx)
	if err != nil {
		return EngineStatus{}, err
	}
	out := projectStatus(st)
	prefs, perr := e.lc.GetPrefs(ctx)
	e.mu.Lock()
	if perr == nil && prefs != nil {
		out.AdvertisedRoutes = slices.Clone(prefs.AdvertiseRoutes)
		e.advertised = slices.Clone(prefs.AdvertiseRoutes)
	}
	out.DNS = e.dns.Clone()
	out.ApprovedRoutes = slices.Clone(e.approved)
	e.mu.Unlock()
	return out, nil
}

func (e *tsnetEngine) Watch(ctx context.Context, emit func(EngineNotify)) error {
	if e.lc == nil {
		return fmt.Errorf("local client unavailable")
	}
	w, err := e.lc.WatchIPNBus(ctx, ipn.NotifyInitialState|ipn.NotifyInitialStatus)
	if err != nil {
		return err
	}
	defer w.Close()
	for {
		n, err := w.Next()
		if err != nil {
			return err
		}
		// The bus no longer carries the netmap: a new one arrives as
		// SelfChange, and DNS has to be fetched separately.
		netMapChanged := n.SelfChange != nil || (n.InitialStatus != nil && n.InitialStatus.Self != nil)
		if netMapChanged {
			var approved []netip.Prefix
			if self := n.SelfChange; self != nil {
				approved = approvedRoutes(append(slices.Clone(self.AllowedIPs), self.PrimaryRoutes...), self.Addresses)
			} else {
				approved = statusApprovedRoutes(n.InitialStatus.Self)
			}
			cfg, err := fetchDNSConfig(ctx, e.lc.DNSConfig)
			e.mu.Lock()
			e.approved = approved
			if err == nil {
				e.dns = projectDNS(cfg)
			}
			e.mu.Unlock()
			if err != nil && ctx.Err() == nil {
				e.log.Warn("dns config refresh failed, keeping the previous settings", "err", err.Error())
			}
		}
		ev := EngineNotify{LoginFinished: n.LoginFinished != nil, NetMapChanged: netMapChanged}
		if n.State != nil {
			s := n.State.String()
			ev.BackendState = &s
		}
		if n.BrowseToURL != nil {
			u := *n.BrowseToURL
			ev.BrowseToURL = &u
		}
		emit(ev)
	}
}

// dnsRetryDelays are the waits between DNS config reads after a failure.
var dnsRetryDelays = []time.Duration{250 * time.Millisecond, time.Second}

// fetchDNSConfig reads the DNS config, retrying a failed read. The caller
// keeps its previous settings when every attempt fails.
func fetchDNSConfig(ctx context.Context, read func(context.Context) (*tailcfg.DNSConfig, error)) (*tailcfg.DNSConfig, error) {
	cfg, err := read(ctx)
	for _, d := range dnsRetryDelays {
		if err == nil {
			return cfg, nil
		}
		select {
		case <-ctx.Done():
			return nil, err
		case <-time.After(d):
		}
		cfg, err = read(ctx)
	}
	return cfg, err
}
